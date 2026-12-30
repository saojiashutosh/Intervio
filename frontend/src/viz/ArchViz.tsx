import { useMemo, type RefObject } from 'react'
import type { NodePatch, StageNode, StageScene, StageStep } from '../types'
import { Icon } from './stage/icons'
import { Packet } from './stage/parts'
import { visibleAt } from './stage/geometry'
import { ArrowDefs, Card, ClassCard, FlowArrow, STRIP, TableCard, classMeasure, rounded, route, tableMeasure, useNarrow, type Box, type Pt } from './stage/draw'

export { route }

/**
 * Architecture diagrams: real components (a web server, middleware, a build cache, a CI stage) drawn as labelled cards,
 * grouped inside containers, joined by arrows that carry packets. Flat, so text stays readable. It reads the same scene data
 * as the other stage modes: node x and y are columns and rows (AX by AY px), a zone's w and h are its size in the same units,
 * and a card's label is "Title\nsmall second line". The player, the patches and the flows are the ones every lesson shares.
 */
export const AX = 150
export const AY = 100
const SPEED = 170
const PAD = 26

export interface ArchProps { scene: StageScene; step: StageStep; i: number; patch: Record<string, NodePatch>; svgRef: RefObject<SVGSVGElement | null>; replay: number; still: boolean; rate: number }


/** Longest note each node ever shows, so a card keeps one size on every step. */
function noteLengths(scene: StageScene) {
  const m = new Map<string, number>()
  for (const s of scene.steps) for (const [id, p] of Object.entries(s.set ?? {})) if (p.pill?.text) m.set(id, Math.max(m.get(id) ?? 0, p.pill.text.length))
  return m
}

function sizeOf(n: StageNode, label: string, note = 0, scene?: StageScene) {
  if (n.kind === 'table' && scene) { const t = tableMeasure(n, scene, note); return { w: t.w, h: t.h } }
  if (n.kind === 'class' && scene) { const t = classMeasure(n, scene, note); return { w: t.w, h: t.h } }
  if (n.kind === 'zone') return { w: (n.w ?? 2) * AX, h: (n.h ?? 2) * AY }
  const [t, s] = label.split('\n')
  return { w: n.w ?? Math.min(230, Math.max(112, Math.max(t.length * 8, (s?.length ?? 0) * 6.2) + 62, note ? note * 6.3 + 30 : 0)), h: (s ? 56 : 46) + (note ? STRIP : 0) }
}

/** The picture's frame: every node at every step, so nothing jumps when parts move or appear. */
function frame(scene: StageScene) {
  const notes = noteLengths(scene)
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity
  for (const n of scene.nodes) {
    const spots = [{ x: n.x, y: n.y }]
    let wide = 0
    for (const s of scene.steps) {
      const p = s.set?.[n.id]
      if (p && (p.x !== undefined || p.y !== undefined)) spots.push({ x: p.x ?? n.x, y: p.y ?? n.y })
    }
    const { w, h } = sizeOf(n, n.label ?? '', notes.get(n.id), scene)
    for (const s of spots) {
      const cx = s.x * AX, cy = s.y * AY, hw = Math.max(w, wide) / 2
      l = Math.min(l, cx - hw); r = Math.max(r, cx + hw); t = Math.min(t, cy - h / 2); b = Math.max(b, cy + h / 2 + 24)
    }
  }
  // lanes that run around the outside (via) need room too, and so do their labels
  const boxes = new Map<string, Box>()
  for (const n of scene.nodes) {
    const { w, h } = sizeOf(n, n.label ?? '', notes.get(n.id), scene)
    boxes.set(n.id, { id: n.id, cx: n.x * AX, cy: n.y * AY, w, h, zone: n.kind === 'zone' })
  }
  const flowVia = scene.steps.flatMap((st) => (st.flows ?? []).filter((f) => f.via).map((f) => ({ a: f.path[0], b: f.path[f.path.length - 1], via: f.via })))
  for (const k of [...scene.links.filter((x) => x.via), ...flowVia]) {
    const A = boxes.get(k.a), B = boxes.get(k.b)
    if (!A || !B) continue
    for (const q of route(A, B, k.via)) { l = Math.min(l, q.x - 18); r = Math.max(r, q.x + 18); t = Math.min(t, q.y - 4); b = Math.max(b, q.y + 24) }
  }
  // extra room at the top: the step's tag and title sit over the picture's top-left corner
  return { x: l - PAD, y: t - PAD - 62, w: r - l + PAD * 2, h: b - t + PAD * 2 + 62 }
}


interface Stack { boxes: Map<string, Box>; order: string[]; W: number; top: number; bottom: number; half: number }
/**
 * Mobile layout: the cards that are on screen at this step, in one column, in the order the traffic reaches them; containers wrap their members.
 * Cards that are not on screen (not there yet, or gone) take no room, so there are no gaps; they wait at the end and stay hidden.
 */
function stackLayout(scene: StageScene, notes: Map<string, number>, visible: Set<string>): Stack {
  const order: string[] = [...(scene.arch?.order ?? [])]
  for (const st of scene.steps) for (const f of st.flows ?? []) for (const id of f.path) if (!order.includes(id)) order.push(id)
  const cards = scene.nodes.filter((n) => n.kind !== 'zone')
  for (const n of [...cards].sort((a, b) => a.y - b.y || a.x - b.x)) if (!order.includes(n.id)) order.push(n.id)
  const zones = scene.nodes.filter((n) => n.kind === 'zone')
  const inside = (n: StageNode, z: StageNode) => Math.abs(n.x - z.x) <= (z.w ?? 2) / 2 && Math.abs(n.y - z.y) <= (z.h ?? 2) / 2
  // two containers can cover the same cards at different steps (a small one, then a taller one): use the one on screen
  const shownZones = zones.filter((z) => visible.has(z.id))
  const zoneOf = (n: StageNode) => [...shownZones].reverse().find((z) => inside(n, z))?.id
  const byId = new Map(scene.nodes.map((n) => [n.id, n]))
  const sized = new Map(cards.map((n) => [n.id, sizeOf(n, n.label ?? '', notes.get(n.id), scene)]))
  const W = Math.max(...[...sized.values()].map((s) => s.w))
  const boxes = new Map<string, Box>()
  const on = order.filter((id) => visible.has(id) && byId.get(id)?.kind !== 'zone')
  let y = 0, prevZone: string | undefined
  on.forEach((id, k) => {
    const n = byId.get(id)!
    const z = zoneOf(n), h = sized.get(id)!.h
    if (k > 0) y += 46 + (z !== prevZone ? (z ? 50 : 0) + (prevZone ? 22 : 0) : 0)
    else if (z) y += 40
    boxes.set(id, { id, cx: 0, cy: y + h / 2, w: W, h, zone: false })
    y += h; prevZone = z
  })
  for (const id of order) {
    const n = byId.get(id)
    if (n && n.kind !== 'zone' && !boxes.has(id)) boxes.set(id, { id, cx: 0, cy: y, w: W, h: sized.get(id)!.h, zone: false })
  }
  let top = Infinity, bottom = -Infinity
  for (const id of on) { const b = boxes.get(id)!; top = Math.min(top, b.cy - b.h / 2); bottom = Math.max(bottom, b.cy + b.h / 2) }
  for (const z of zones) {
    const mem = on.filter((id) => inside(byId.get(id)!, z)).map((id) => boxes.get(id)!)
    if (shownZones.includes(z) && mem.length) {
      const t = Math.min(...mem.map((b) => b.cy - b.h / 2)), b = Math.max(...mem.map((x) => x.cy + x.h / 2))
      boxes.set(z.id, { id: z.id, cx: 0, cy: (t + b) / 2 - 18, w: W + 44, h: b - t + 76, zone: true })
      top = Math.min(top, t - 58); bottom = Math.max(bottom, b + 20)
    } else boxes.set(z.id, { id: z.id, cx: 0, cy: 0, w: W + 44, h: 60, zone: true })
  }
  return { boxes, order: on, W, top: Number.isFinite(top) ? top : 0, bottom: Number.isFinite(bottom) ? bottom : 0, half: (W + (shownZones.length ? 44 : 0)) / 2 }
}

export function ArchCanvas({ scene, step, i, patch, svgRef, replay, still, rate }: ArchProps) {
  const notes = useMemo(() => noteLengths(scene), [scene])
  const narrow = useNarrow()
  const here = useMemo(() => new Set(scene.nodes.filter((n) => visibleAt(n, patch[n.id], i)).map((n) => n.id)), [scene, patch, i])
  const stack = useMemo(() => (narrow ? stackLayout(scene, notes, here) : null), [narrow, scene, notes, here])
  // the picture keeps one height on every step (the tallest layout), so the page below does not jump while you step
  const span = useMemo(() => {
    if (!narrow) return null
    let t = Infinity, b = -Infinity, half = 0
    for (let k = 0; k < scene.steps.length; k++) {
      const L = stackLayout(scene, notes, new Set(scene.nodes.filter((n) => visibleAt(n, undefined, k)).map((n) => n.id)))
      t = Math.min(t, L.top); b = Math.max(b, L.bottom); half = Math.max(half, L.half)
    }
    return { t, b, half }
  }, [narrow, scene, notes])
  const baseView = useMemo(() => frame(scene), [scene])
  const boxes = useMemo(() => {
    if (stack) return stack.boxes
    const m = new Map<string, Box>()
    for (const n of scene.nodes) {
      const p = patch[n.id]
      const { w, h } = sizeOf(n, p?.label ?? n.label ?? '', notes.get(n.id), scene)
      m.set(n.id, { id: n.id, cx: (p?.x ?? n.x) * AX, cy: (p?.y ?? n.y) * AY, w, h, zone: n.kind === 'zone' })
    }
    return m
  }, [scene, patch, notes, stack])
  const byId = useMemo(() => new Map(scene.nodes.map((n) => [n.id, n])), [scene])
  const shown = (id: string) => { const n = byId.get(id); return !!n && visibleAt(n, patch[id], i) }
  // a lane is used by the link that goes the same way; a flow against a plain link uses that link's lane too
  const viaOf = (a: string, b: string) => {
    const fwd = scene.links.find((l) => l.a === a && l.b === b)
    return fwd ? fwd.via : scene.links.find((l) => l.a === b && l.b === a)?.via
  }
  const idx = (id: string) => (stack ? stack.order.indexOf(id) : -1)
  const adj = (a: string, b: string, via?: string) => {
    if (!stack) return via
    if (via === 'above' || via === 'right') return 'right'
    if (via === 'below' || via === 'left') return 'left'
    return Math.abs(idx(a) - idx(b)) === 1 ? undefined : (idx(a) + idx(b)) % 2 ? 'right' : 'left'
  }
  // stack layout: straight vertical arrows run down the right of the column, clear of the container titles
  const shift = stack ? stack.W * 0.27 : 0
  const rt = (A: Box, B: Box, via?: string) => {
    const p = route(A, B, via)
    return stack && p.length === 2 && p[0].x === p[1].x ? p.map((q) => ({ x: q.x + shift, y: q.y })) : p
  }
  const lane = (ids: string[], via?: string) => {
    const pts: Pt[] = []
    for (let k = 1; k < ids.length; k++) {
      const A = boxes.get(ids[k - 1]), B = boxes.get(ids[k])
      if (!A || !B) continue
      const seg = rt(A, B, adj(ids[k - 1], ids[k], via ?? viaOf(ids[k - 1], ids[k])))
      // a packet that goes through a card enters at one edge and leaves at another: edge -> centre -> edge keeps the corners square
      if (pts.length) pts.push({ x: A.cx + shift, y: A.cy })
      pts.push(...seg)
    }
    return pts
  }
  const flows = step.flows ?? []
  const busy = new Set(flows.flatMap((f) => f.path))
  const view = useMemo(() => {
    if (span) return { x: -span.half - 62, y: span.t - 118, w: span.half * 2 + 124, h: span.b - span.t + 158 }
    return baseView
  }, [span, baseView])
  const order = [...scene.nodes].sort((a, b) => Number(b.kind === 'zone') - Number(a.kind === 'zone'))
  const uid = `arch${scene.id}`

  return (
    <svg ref={svgRef} className={`arch-svg${stack ? ' stack' : ''}`} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} style={{ aspectRatio: `${view.w} / ${view.h}` }} role="img" aria-label={`${scene.title}, step ${i + 1} of ${scene.steps.length}: ${step.title}`}>
      <ArrowDefs id={`${uid}-ah`} />

      {/* containers sit behind everything */}
      {order.filter((n) => n.kind === 'zone').map((n) => {
        const b = boxes.get(n.id)!, [title, sub] = (patch[n.id]?.label ?? n.label ?? '').split('\n')
        return (
          <g key={n.id} className={`arch-zone tone-${patch[n.id]?.tone ?? n.tone ?? 'grey'} as-${patch[n.id]?.status ?? 'ok'} ${shown(n.id) ? '' : 'gone'}`} data-node={n.id} style={{ transform: `translate(${b.cx}px, ${b.cy}px)` }}>
            <rect x={-b.w / 2} y={-b.h / 2} width={b.w} height={b.h} rx={18} />
            <g className="arch-zone-title" transform={`translate(${-b.w / 2 + 16} ${-b.h / 2 + 18})`}>
              {n.icon && <Icon name={n.icon} size={14} x={7} y={0} />}
              <text x={n.icon ? 22 : 0} y={4}>{title}</text>
              {sub && <text className="arch-zone-sub" x={n.icon ? 22 : 0} y={19}>{sub}</text>}
            </g>
          </g>
        )
      })}

      {/* the fixed arrows between components */}
      <g className="arch-links">
        {scene.links.map((l, k) => {
          const A = boxes.get(l.a), B = boxes.get(l.b)
          if (!A || !B) return null
          const on = shown(l.a) && shown(l.b) && (l.from === undefined || i >= l.from) && (l.until === undefined || i <= l.until)
          const pts = rt(A, B, adj(l.a, l.b, l.via))
          // a long label cannot sit beside a lane in a narrow column, so it runs along the lane
          const along = !!stack && pts.length > 2
          const label = along && Math.abs(pts[2].y - pts[1].y) <= (l.label?.length ?? 0) * 6 + 16 ? undefined : l.label
          const mid = pts.length === 2 ? undefined : { x: (pts[1].x + pts[2].x) / 2 + (along ? (((pts[1].x + pts[2].x) / 2) > 0 ? -7 : 14) : 0), y: (pts[1].y + pts[2].y) / 2 }
          return <FlowArrow key={k} pts={pts} markerId={`${uid}-ah`} dir={l.dir ?? 'to'} dash={l.dash} gone={!on} label={label} labelAt={mid} rotate={along} />
        })}
      </g>

      {/* the lit route of this step's traffic */}
      <g className="arch-lit" key={`lit-${i}-${replay}`}>
        {flows.map((f, k) => {
          const pts = lane(f.path, f.via)
          return pts.length > 1 ? <path key={k} className={`pk-${f.kind} ${still ? 'still' : ''}`} d={rounded(pts)} /> : null
        })}
      </g>

      {order.filter((n) => n.kind !== 'zone').map((n) => {
        const b = boxes.get(n.id)!, p = patch[n.id]
        const label = p?.label ?? n.label ?? ''
        const tone = p?.tone ?? n.tone ?? 'blue', st = p?.status ?? 'ok'
        const common = { id: n.id, box: b, label, tone, status: st, pill: p?.pill, hasNote: notes.has(n.id), busy: busy.has(n.id), gone: !shown(n.id) }
        if (n.kind === 'table') return <TableCard key={n.id} {...common} icon={n.icon} cols={n.table?.cols ?? []} widths={tableMeasure(n, scene, notes.get(n.id)).cols} rows={p?.rows ?? n.table?.rows ?? []} sort={p?.sort} />
        if (n.kind === 'class') return <ClassCard key={n.id} {...common} icon={n.icon} members={p?.members ?? n.cls?.members ?? []} fields={classMeasure(n, scene, notes.get(n.id)).fields} />
        const icon = n.icon ?? (n.kind === 'db' ? 'db' : n.kind === 'device' ? 'laptop' : n.kind === 'crowd' ? 'users' : 'box')
        return <Card key={n.id} {...common} icon={icon} />
      })}

      <g className="packets" key={`${i}-${replay}-${rate}`}>
        {flows.flatMap((f, fi) => {
          const pts = lane(f.path, f.via)
          if (pts.length < 2) return []
          let length = 0
          for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y)
          const move = Math.max(0.9, length / SPEED) / rate, n = f.n ?? 2
          return Array.from({ length: n }, (_, k) => (
            <Packet key={`${fi}-${k}`} pts={pts} kind={f.kind} begin={((f.delay ?? 0) + k * 0.55 + fi * 0.15) / rate} move={move} gap={Math.max(0.6 / rate, (n * 0.55 + 0.9) / rate - move)} still={still} />
          ))
        })}
      </g>
    </svg>
  )
}

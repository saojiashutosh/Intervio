import { useMemo, useSyncExternalStore, type RefObject } from 'react'
import type { NodePatch, StageNode, StageScene, StageStep } from '../types'
import { Icon } from './stage/icons'
import { Packet } from './stage/parts'
import { visibleAt } from './stage/geometry'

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

interface Pt { x: number; y: number }
interface Box { id: string; cx: number; cy: number; w: number; h: number; zone: boolean }
export interface ArchProps { scene: StageScene; step: StageStep; i: number; patch: Record<string, NodePatch>; svgRef: RefObject<SVGSVGElement | null>; replay: number; still: boolean; rate: number }

const TONE_ICON: Record<string, string> = { green: 'check', red: 'alert', orange: 'alert', yellow: 'clock', blue: 'bolt' }
/** A card shows its note (what this step does to it) in a status row at the bottom, so notes never cover the arrows between cards. */
const STRIP = 22

/** Longest note each node ever shows, so a card keeps one size on every step. */
function noteLengths(scene: StageScene) {
  const m = new Map<string, number>()
  for (const s of scene.steps) for (const [id, p] of Object.entries(s.set ?? {})) if (p.pill?.text) m.set(id, Math.max(m.get(id) ?? 0, p.pill.text.length))
  return m
}

function sizeOf(n: StageNode, label: string, note = 0) {
  if (n.kind === 'zone') return { w: (n.w ?? 2) * AX, h: (n.h ?? 2) * AY }
  const [t, s] = label.split('\n')
  return { w: n.w ?? Math.min(230, Math.max(112, Math.max(t.length * 8, (s?.length ?? 0) * 6.2) + 62, note ? note * 6.3 + 30 : 0)), h: (s ? 56 : 46) + (note ? STRIP : 0) }
}

/** Orthogonal route from the edge of one box to the edge of another. `via` forces a lane around the outside (used for a return path). */
export function route(a: Box, b: Box, via?: string): Pt[] {
  const aw = a.w / 2, ah = a.h / 2, bw = b.w / 2, bh = b.h / 2
  // lanes between cards that are further apart run further out, so several lanes side by side do not lie on top of each other
  const off = 16 + Math.min(5, Math.round(Math.hypot(a.cx - b.cx, a.cy - b.cy) / 110)) * 7
  if (via === 'below' || via === 'above') {
    const s = via === 'below' ? 1 : -1
    const y = s > 0 ? Math.max(a.cy + ah, b.cy + bh) + off : Math.min(a.cy - ah, b.cy - bh) - off
    return [{ x: a.cx, y: a.cy + s * ah }, { x: a.cx, y }, { x: b.cx, y }, { x: b.cx, y: b.cy + s * bh }]
  }
  if (via === 'right' || via === 'left') {
    const s = via === 'right' ? 1 : -1
    const x = s > 0 ? Math.max(a.cx + aw, b.cx + bw) + off : Math.min(a.cx - aw, b.cx - bw) - off
    return [{ x: a.cx + s * aw, y: a.cy }, { x, y: a.cy }, { x, y: b.cy }, { x: b.cx + s * bw, y: b.cy }]
  }
  const dx = b.cx - a.cx, dy = b.cy - a.cy
  if (Math.abs(dy) < 6) { const s = Math.sign(dx) || 1; return [{ x: a.cx + s * aw, y: a.cy }, { x: b.cx - s * bw, y: a.cy }] }
  if (Math.abs(dx) < 6) { const s = Math.sign(dy) || 1; return [{ x: a.cx, y: a.cy + s * ah }, { x: a.cx, y: b.cy - s * bh }] }
  if (Math.abs(dx) >= Math.abs(dy)) {
    const s = Math.sign(dx), x1 = a.cx + s * aw, x2 = b.cx - s * bw, m = (x1 + x2) / 2
    return [{ x: x1, y: a.cy }, { x: m, y: a.cy }, { x: m, y: b.cy }, { x: x2, y: b.cy }]
  }
  const s = Math.sign(dy), y1 = a.cy + s * ah, y2 = b.cy - s * bh, m = (y1 + y2) / 2
  return [{ x: a.cx, y: y1 }, { x: a.cx, y: m }, { x: b.cx, y: m }, { x: b.cx, y: y2 }]
}

/** The path with softly rounded corners. */
function rounded(pts: Pt[], r = 9) {
  if (pts.length < 3) return 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let k = 1; k < pts.length - 1; k++) {
    const p = pts[k - 1], c = pts[k], n = pts[k + 1]
    const l1 = Math.hypot(c.x - p.x, c.y - p.y), l2 = Math.hypot(n.x - c.x, n.y - c.y), rr = Math.min(r, l1 / 2, l2 / 2)
    const a = { x: c.x - ((c.x - p.x) / l1) * rr, y: c.y - ((c.y - p.y) / l1) * rr }, b = { x: c.x + ((n.x - c.x) / l2) * rr, y: c.y + ((n.y - c.y) / l2) * rr }
    d += ` L${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${c.x.toFixed(1)} ${c.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
  }
  const e = pts[pts.length - 1]
  return d + ` L${e.x.toFixed(1)} ${e.y.toFixed(1)}`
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
    const { w, h } = sizeOf(n, n.label ?? '', notes.get(n.id))
    for (const s of spots) {
      const cx = s.x * AX, cy = s.y * AY, hw = Math.max(w, wide) / 2
      l = Math.min(l, cx - hw); r = Math.max(r, cx + hw); t = Math.min(t, cy - h / 2); b = Math.max(b, cy + h / 2 + 24)
    }
  }
  // lanes that run around the outside (via) need room too, and so do their labels
  const boxes = new Map<string, Box>()
  for (const n of scene.nodes) {
    const { w, h } = sizeOf(n, n.label ?? '', notes.get(n.id))
    boxes.set(n.id, { id: n.id, cx: n.x * AX, cy: n.y * AY, w, h, zone: n.kind === 'zone' })
  }
  const flowVia = scene.steps.flatMap((st) => (st.flows ?? []).filter((f) => f.via).map((f) => ({ a: f.path[0], b: f.path[f.path.length - 1], via: f.via })))
  for (const k of [...scene.links.filter((x) => x.via), ...flowVia]) {
    const A = boxes.get(k.a), B = boxes.get(k.b)
    if (!A || !B) continue
    for (const q of route(A, B, k.via)) { l = Math.min(l, q.x - 18); r = Math.max(r, q.x + 18); t = Math.min(t, q.y - 4); b = Math.max(b, q.y + 24) }
  }
  // extra room at the top: the step's tag and title sit over the picture's top-left corner
  return { x: l - PAD, y: t - PAD - 46, w: r - l + PAD * 2, h: b - t + PAD * 2 + 46 }
}


/** On a phone-width screen the picture becomes one column read top to bottom, so the text stays full size instead of scrolling sideways. */
const NARROW = '(max-width: 760px)'
function useNarrow() {
  return useSyncExternalStore(
    (cb) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {}
      const m = window.matchMedia(NARROW)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(NARROW).matches,
    () => false,
  )
}

interface Stack { boxes: Map<string, Box>; order: string[]; W: number }
/** Mobile layout: the cards in one column in the order the traffic reaches them; containers wrap their members. */
function stackLayout(scene: StageScene, notes: Map<string, number>): Stack {
  const order: string[] = []
  for (const st of scene.steps) for (const f of st.flows ?? []) for (const id of f.path) if (!order.includes(id)) order.push(id)
  const cards = scene.nodes.filter((n) => n.kind !== 'zone')
  for (const n of [...cards].sort((a, b) => a.y - b.y || a.x - b.x)) if (!order.includes(n.id)) order.push(n.id)
  const zones = scene.nodes.filter((n) => n.kind === 'zone')
  const zoneOf = (n: StageNode) => zones.find((z) => Math.abs(n.x - z.x) <= (z.w ?? 2) / 2 && Math.abs(n.y - z.y) <= (z.h ?? 2) / 2)?.id
  const byId = new Map(scene.nodes.map((n) => [n.id, n]))
  const sized = new Map(cards.map((n) => [n.id, sizeOf(n, n.label ?? '', notes.get(n.id))]))
  const W = Math.max(...[...sized.values()].map((s) => s.w))
  const boxes = new Map<string, Box>()
  let y = 0, prevZone: string | undefined
  const bounds = new Map<string, { t: number; b: number }>()
  order.forEach((id, k) => {
    const n = byId.get(id)
    if (!n || n.kind === 'zone') return
    const z = zoneOf(n), h = sized.get(id)!.h
    if (k > 0) y += 46 + (z !== prevZone ? (z ? 50 : 0) + (prevZone ? 22 : 0) : 0)
    else if (z) y += 40
    const cy = y + h / 2
    boxes.set(id, { id, cx: 0, cy, w: W, h, zone: false })
    if (z) { const bz = bounds.get(z); bounds.set(z, { t: bz ? bz.t : cy - h / 2, b: cy + h / 2 }) }
    y += h; prevZone = z
  })
  for (const z of zones) {
    const bz = bounds.get(z.id)
    if (bz) boxes.set(z.id, { id: z.id, cx: 0, cy: (bz.t + bz.b) / 2 - 18, w: W + 44, h: bz.b - bz.t + 76, zone: true })
  }
  return { boxes, order, W }
}

export function ArchCanvas({ scene, step, i, patch, svgRef, replay, still, rate }: ArchProps) {
  const notes = useMemo(() => noteLengths(scene), [scene])
  const narrow = useNarrow()
  const stack = useMemo(() => (narrow ? stackLayout(scene, notes) : null), [narrow, scene, notes])
  const baseView = useMemo(() => frame(scene), [scene])
  const boxes = useMemo(() => {
    if (stack) return stack.boxes
    const m = new Map<string, Box>()
    for (const n of scene.nodes) {
      const p = patch[n.id]
      const { w, h } = sizeOf(n, p?.label ?? n.label ?? '', notes.get(n.id))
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
    if (stack) {
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity
      for (const bx of stack.boxes.values()) { l = Math.min(l, bx.cx - bx.w / 2); r = Math.max(r, bx.cx + bx.w / 2); t = Math.min(t, bx.cy - bx.h / 2); b = Math.max(b, bx.cy + bx.h / 2) }
      return { x: l - 62, y: t - 20 - 46, w: r - l + 124, h: b - t + 40 + 46 + 20 }
    }
    return baseView
  }, [stack, baseView])
  const order = [...scene.nodes].sort((a, b) => Number(b.kind === 'zone') - Number(a.kind === 'zone'))
  const uid = `arch${scene.id}`

  return (
    <svg ref={svgRef} className={`arch-svg${stack ? ' stack' : ''}`} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} style={{ aspectRatio: `${view.w} / ${view.h}` }} role="img" aria-label={`${scene.title}, step ${i + 1} of ${scene.steps.length}: ${step.title}`}>
      <defs>
        <marker id={`${uid}-ah`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M1,1.5 L9,5 L1,8.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></marker>
      </defs>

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
          const pts = rt(A, B, adj(l.a, l.b, l.via)), dir = l.dir ?? 'to'
          const mid = pts.length === 2 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : { x: (pts[1].x + pts[2].x) / 2, y: (pts[1].y + pts[2].y) / 2 }
          return (
            <g key={k} className={`arch-link ${l.dash ? 'dash' : ''} ${on ? '' : 'gone'}`}>
              <path d={rounded(pts)} markerEnd={dir !== 'none' ? `url(#${uid}-ah)` : undefined} markerStart={dir === 'both' ? `url(#${uid}-ah)` : undefined} />
              {l.label && (stack && pts.length > 2
                // a long label cannot sit beside a lane in a narrow column, so it runs along the lane
                ? Math.abs(pts[2].y - pts[1].y) > l.label.length * 6 + 16 && <text transform={`translate(${mid.x + (mid.x > 0 ? -7 : 14)} ${mid.y}) rotate(-90)`} textAnchor="middle">{l.label}</text>
                : <text x={mid.x} y={mid.y - 6} textAnchor="middle">{l.label}</text>)}
            </g>
          )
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
        const [title, sub] = (p?.label ?? n.label ?? '').split('\n')
        const tone = p?.tone ?? n.tone ?? 'blue', st = p?.status ?? 'ok'
        const icon = n.icon ?? (n.kind === 'db' ? 'db' : n.kind === 'device' ? 'laptop' : n.kind === 'crowd' ? 'users' : 'box')
        const pill = p?.pill, hasNote = notes.has(n.id), base = b.h - (hasNote ? STRIP : 0), top = -b.h / 2
        const pIcon = pill ? pill.icon ?? TONE_ICON[pill.tone ?? ''] : undefined
        const room = Math.floor((b.w - 26 - (pIcon ? 16 : 0)) / 6.3)
        const note = pill ? (pill.text.length > room ? pill.text.slice(0, Math.max(1, room - 1)) + '…' : pill.text) : ''
        return (
          <g key={n.id} className={`arch-card tone-${tone} as-${st} ${shown(n.id) ? '' : 'gone'} ${busy.has(n.id) ? 'busy' : ''}`} data-node={n.id} style={{ transform: `translate(${b.cx}px, ${b.cy}px)` }}>
            <rect className="arch-card-bg" x={-b.w / 2} y={top} width={b.w} height={b.h} rx={12} />
            <rect className="arch-card-tab" x={-b.w / 2 + 7} y={top + 7} width={36} height={base - 14} rx={8} />
            <Icon name={icon} size={19} x={-b.w / 2 + 25} y={top + base / 2} />
            <text className="arch-title" x={-b.w / 2 + 54} y={top + (sub ? 24 : base / 2 + 5)}>{title}</text>
            {sub && <text className="arch-sub" x={-b.w / 2 + 54} y={top + 41}>{sub}</text>}
            {st === 'down' && <path className="arch-x" d={`M${b.w / 2 - 22},${top + 8} l10,10 m0,-10 l-10,10`} />}
            {pill && (
              <g className={`arch-note tone-${pill.tone ?? 'grey'}`} transform={`translate(0 ${top + base + (STRIP - 4) / 2 - 1})`}>
                <rect x={-b.w / 2 + 6} y={-(STRIP - 4) / 2} width={b.w - 12} height={STRIP - 4} rx={(STRIP - 4) / 2} />
                {pIcon && <Icon name={pIcon} size={11} x={-b.w / 2 + 20} y={0} />}
                <text x={pIcon ? 7 : 0} y={4} textAnchor="middle">{note}</text>
              </g>
            )}
          </g>
        )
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

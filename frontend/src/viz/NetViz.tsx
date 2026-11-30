import { useMemo, useState, type ReactElement, type RefObject } from 'react'
import type { Flow, NodePatch, StageNode, StageScene, StageStep } from '../types'
import { iso, visibleAt } from './stage/geometry'

/** Networking scenes: a blueprint canvas with line-art devices, protocol-coloured packets that travel along dashed links,
 *  a sequence (ladder) view and a table of every packet. Positions are isometric cells, like the rest of the Stage engine. */

const KIND_COLOR: Record<string, string> = { dns: '#3b82f6', tcp: '#22c55e', tls: '#14b8a6', request: '#f5b301', response: '#8b5cf6', ws: '#ec4899', event: '#ec4899', query: '#06b6d4', error: '#ef4444' }
const color = (k: string) => KIND_COLOR[k] ?? '#7da2ff'
const pts = (a: { x: number; y: number }[]) => a.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

function Box({ w, d, h, z = 0 }: { w: number; d: number; h: number; z?: number }) {
  const T = [iso(-w / 2, -d / 2, z + h), iso(w / 2, -d / 2, z + h), iso(w / 2, d / 2, z + h), iso(-w / 2, d / 2, z + h)]
  const left = [iso(-w / 2, d / 2, z + h), iso(w / 2, d / 2, z + h), iso(w / 2, d / 2, z), iso(-w / 2, d / 2, z)]
  const right = [iso(w / 2, d / 2, z + h), iso(w / 2, -d / 2, z + h), iso(w / 2, -d / 2, z), iso(w / 2, d / 2, z)]
  return <g><polygon className="net-left" points={pts(left)} /><polygon className="net-right" points={pts(right)} /><polygon className="net-top" points={pts(T)} /></g>
}
const line = (a: { x: number; y: number }, b: { x: number; y: number }, cls = 'net-detail') => <line className={cls} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />

/** The devices, drawn as outlines around (0, 0) = the floor centre. */
function Device({ icon }: { icon: string }): ReactElement {
  if (icon === 'laptop') {
    const s = [iso(-0.72, -0.5, 6), iso(0.72, -0.5, 6), iso(0.72, -0.68, 58), iso(-0.72, -0.68, 58)]
    const inner = [iso(-0.6, -0.52, 12), iso(0.6, -0.52, 12), iso(0.6, -0.66, 52), iso(-0.6, -0.66, 52)]
    return (
      <g>
        <Box w={1.44} d={1.0} h={6} />
        <polygon className="net-screen" points={pts(s)} /><polygon className="net-glass" points={pts(inner)} />
        {[0.15, 0.3, 0.45, 0.6, 0.75].map((k) => <g key={k}>{line(iso(-0.6, 0.45 - k * 0.7, 6), iso(0.6, 0.45 - k * 0.7, 6))}</g>)}
        {[0.3, 0.5, 0.7].map((k) => <g key={k}>{line(iso(-0.5, -0.5, 18 + k * 30), iso(0.15, -0.5, 18 + k * 30))}</g>)}
      </g>
    )
  }
  if (icon === 'router') {
    const top = iso(0.45, -0.3, 16), tip = iso(0.45, -0.3, 56)
    return (
      <g>
        <Box w={1.5} d={0.95} h={16} />
        {line(top, tip, 'net-antenna')}<circle className="net-led" cx={tip.x} cy={tip.y} r={2.6} />
        {[-0.5, -0.17, 0.17, 0.5].map((k, n) => { const p = iso(k, 0.475, 9); return <circle key={n} className="net-led" cx={p.x} cy={p.y} r={1.8} /> })}
      </g>
    )
  }
  if (icon === 'rack' || icon === 'rack2') {
    const big = icon === 'rack'
    const h = big ? 74 : 46, w = big ? 0.525 : 0.45
    const slots = big ? [18, 34, 50, 66] : [14, 26, 38]
    return (
      <g>
        <Box w={w * 2} d={w * 2} h={h} />
        {slots.map((z) => { const led = iso(w - 0.12, w, z - 5); return <g key={z}>{line(iso(-w, w, z), iso(w, w, z))}<circle className="net-led" cx={led.x} cy={led.y} r={1.7} /></g> })}
      </g>
    )
  }
  if (icon === 'cloud') {
    return (
      <g transform="translate(0 -34)">
        <g transform="translate(-52 -48) scale(4.3)"><path className="net-cloud" d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 11a3.5 3.5 0 0 1-.5 7z" /></g>
        <g transform="translate(0 -4)"><circle className="net-detail" r="11" /><ellipse className="net-detail" rx="5" ry="11" /><line className="net-detail" x1="-11" x2="11" y1="0" y2="0" /><path className="net-detail" d="M-9 -5.5h18M-9 5.5h18" /></g>
      </g>
    )
  }
  if (icon === 'db') {
    return (
      <g>
        <path className="net-top" d="M-34,-48 v48 a34,16 0 0 0 68,0 v-48" />
        <ellipse className="net-top" cx={0} cy={-48} rx={34} ry={16} />
        {[-30, -14].map((y) => <path key={y} className="net-detail" d={`M-34,${y} a34,16 0 0 0 68,0`} />)}
      </g>
    )
  }
  return <Box w={1.2} d={1.2} h={40} />
}

interface Pos { n: StageNode; x: number; y: number }

export interface NetProps {
  scene: StageScene; step: StageStep; i: number; patch: Record<string, NodePatch>; svgRef: RefObject<SVGSVGElement | null>; replay: number; still: boolean
}

/** One timeline for a step: each packet leaves when the one before it has arrived. */
function timeline(flows: Flow[]) {
  let t = 0.15
  return flows.map((f) => { const d = f.delay ?? t; const run = 1.25; t = d + run + 0.2; return { f, begin: d, run } })
}

export function NetCanvas({ scene, step, i, patch, svgRef, replay, still }: NetProps) {
  const nodes: Pos[] = scene.nodes.map((n) => ({ n, x: patch[n.id]?.x ?? n.x, y: patch[n.id]?.y ?? n.y }))
  const at = (id: string) => nodes.find((p) => p.n.id === id)
  const anchor = (id: string, up = 14) => { const p = at(id)!; return iso(p.x, p.y, up) }
  // frame the picture around the devices
  const box = useMemo(() => {
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity
    for (const n of scene.nodes) { const o = iso(n.x, n.y); l = Math.min(l, o.x - 90); r = Math.max(r, o.x + 100); t = Math.min(t, o.y - 120); b = Math.max(b, o.y + 70) }
    const w = Math.max(r - l, 640), h = Math.max(b - t, 340)
    return { x: (l + r) / 2 - w / 2, y: (t + b) / 2 - h / 2, w, h }
  }, [scene])
  const flows = (step.flows ?? []).filter((f) => f.path.length >= 2)
  const tl = timeline(flows)
  const lit = new Map<string, { kind: string; begin: number }>()
  tl.forEach(({ f, begin }) => { for (let k = 1; k < f.path.length; k++) lit.set(`${f.path[k - 1]}|${f.path[k]}`, { kind: f.kind, begin }) })
  const busy = new Set(flows.flatMap((f) => f.path))
  const ordered = [...nodes].sort((a, b) => a.x + a.y - (b.x + b.y))
  const seg = (a: string, b: string) => lit.get(`${a}|${b}`) ?? lit.get(`${b}|${a}`)
  return (
    <svg ref={svgRef} className="net-svg" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label={`${scene.title}, step ${i + 1}: ${step.title}`}>
      <defs>
        <pattern id="net-grid" width="56" height="32" patternUnits="userSpaceOnUse"><path d="M0 16 L28 0 M28 32 L56 16 M0 16 L28 32 M28 0 L56 16" className="net-gridline" /></pattern>
        <filter id="net-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="url(#net-grid)" />
      {/* dashed links, lit in the protocol's colour while a packet runs along them */}
      <g key={`links-${i}-${replay}`}>
        {scene.links.map((l, k) => {
          if (!at(l.a) || !at(l.b)) return null
          const A = anchor(l.a), B = anchor(l.b)
          const on = seg(l.a, l.b)
          return (
            <g key={k}>
              <line className="net-link" x1={A.x} y1={A.y} x2={B.x} y2={B.y} />
              {on && !still && <line className="net-link-lit" style={{ stroke: color(on.kind), animationDelay: `${on.begin}s` }} x1={A.x} y1={A.y} x2={B.x} y2={B.y} />}
            </g>
          )
        })}
      </g>
      {ordered.map(({ n, x, y }) => {
        const o = iso(x, y), shown = visibleAt(n, patch[n.id], i)
        const [name, sub] = (patch[n.id]?.label ?? n.label ?? '').split('\n')
        return (
          <g key={n.id} className={`net-node ${shown ? '' : 'gone'} ${busy.has(n.id) ? 'busy' : flows.length ? 'idle' : ''}`} transform={`translate(${o.x} ${o.y})`} data-node={n.id}>
            <ellipse className="net-shadow" cx={0} cy={4} rx={54} ry={22} />
            <Device icon={n.icon ?? 'rack'} />
            <text className="net-name" x={0} y={50} textAnchor="middle">{name}</text>
            {sub && <text className="net-sub" x={0} y={64} textAnchor="middle">{sub}</text>}
            {patch[n.id]?.pill && <g className="net-pill" transform="translate(0 -92)"><rect x={-60} y={-12} width={120} height={24} rx={4} /><text y={4} textAnchor="middle">{patch[n.id]!.pill!.text}</text></g>}
          </g>
        )
      })}
      {/* arrival rings and the packets themselves */}
      <g key={`pk-${i}-${replay}`}>
        {tl.map(({ f, begin, run }, k) => {
          const path = f.path.filter((id) => at(id)).map((id) => anchor(id, 20))
          if (path.length < 2) return null
          const d = 'M' + path.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')
          const last = path[path.length - 1]
          const w = Math.max(58, (f.label ?? '').length * 6.4 + 16), h = f.sub ? 30 : 20
          const c = color(f.kind)
          if (still) return <g key={k} transform={`translate(${last.x} ${last.y - 26})`}><rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} className="net-packet" style={{ stroke: c }} /><text className="net-pk-label" y={f.sub ? -2 : 4} textAnchor="middle" style={{ fill: c }}>{f.label}</text></g>
          return (
            <g key={k}>
              <ellipse className="net-ping" cx={last.x} cy={last.y + 6} rx={40} ry={18} style={{ stroke: c, animationDelay: `${begin + run}s` }} />
              <g opacity={0}>
                <animateMotion path={d} dur={`${run}s`} begin={`${begin}s`} fill="freeze" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".5 0 .35 1" />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.92;1" dur={`${run}s`} begin={`${begin}s`} fill="freeze" />
                <g transform="translate(0 -24)" filter="url(#net-glow)">
                  <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} className="net-packet" style={{ stroke: c }} />
                  <rect x={-w / 2} y={-h / 2} width={w} height={f.sub ? 13 : h} rx={3} style={{ fill: c, opacity: f.sub ? 1 : 0.18 }} />
                  <text className="net-pk-label" y={f.sub ? -h / 2 + 10 : 4} textAnchor="middle" style={{ fill: f.sub ? '#fff' : c }}>{f.label}</text>
                  {f.sub && <text className="net-pk-sub" y={h / 2 - 5} textAnchor="middle">{f.sub}</text>}
                </g>
              </g>
            </g>
          )
        })}
      </g>
    </svg>
  )
}

export interface Row { no: number; step: number; at: string; src: string; dst: string; kind: string; proto: string; info: string; size: string; srcId: string; dstId: string; label: string }

/** Every labelled packet of the lesson, in order, with who sent it to whom. */
export function packetRows(scene: StageScene): Row[] {
  const ip = (id: string) => { const n = scene.nodes.find((x) => x.id === id); const l = (n?.label ?? id).split('\n'); return l[1] ?? l[0] }
  const rows: Row[] = []
  scene.steps.forEach((st, s) => (st.flows ?? []).forEach((f) => {
    if (!f.label) return
    rows.push({ no: rows.length + 1, step: s, at: f.at ?? '', src: ip(f.path[0]), dst: ip(f.path[f.path.length - 1]), kind: f.kind, proto: f.kind === 'request' || f.kind === 'response' || f.kind === 'error' ? 'HTTP' : f.kind === 'event' ? 'WS/SSE' : f.kind === 'query' ? 'SQL' : f.kind.toUpperCase(), info: f.info ?? f.label, size: f.size ?? '', srcId: f.path[0], dstId: f.path[f.path.length - 1], label: f.label })
  }))
  return rows
}

export function PacketTable({ rows, i, go }: { rows: Row[]; i: number; go: (step: number) => void }) {
  if (!rows.length) return null
  return (
    <div className="net-table-wrap">
      <div className="net-table-head"><b>PACKET FLOW</b>{['dns', 'tcp', 'tls', 'request', 'response', 'event', 'query', 'error'].filter((k) => rows.some((r) => r.kind === k)).map((k) => <span key={k}><i style={{ background: color(k) }} />{k === 'request' ? 'Request' : k === 'response' ? 'Response' : k === 'event' ? 'Event / frame' : k === 'query' ? 'DB query' : k === 'error' ? 'Error' : k.toUpperCase()}</span>)}</div>
      <table className="net-table">
        <thead><tr><th>No.</th><th>Time</th><th>Source</th><th>Destination</th><th>Protocol</th><th>Info</th><th>Size</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.no} className={r.step === i ? 'now' : r.step < i ? 'past' : 'next'} onClick={() => go(r.step)}>
              <td><span className="net-no" style={{ background: color(r.kind) }}>{r.no}</span></td><td>{r.at}</td><td>{r.src}</td><td>{r.dst}</td><td>{r.proto}</td><td>{r.info}</td><td>{r.size}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The same packets as a ladder: one vertical line per device, one slanted arrow per packet. */
export function Sequence({ scene, rows, i }: { scene: StageScene; rows: Row[]; i: number }) {
  const ids = [...new Set(rows.flatMap((r) => [r.srcId, r.dstId]))].sort((a, b) => { const A = scene.nodes.find((n) => n.id === a)!, B = scene.nodes.find((n) => n.id === b)!; return (A.x - A.y) - (B.x - B.y) })
  if (!ids.length) return null
  const W = 640, colX = (k: number) => 110 + (k * (W - 220)) / Math.max(1, ids.length - 1)
  const ROW = 44, top = 70
  let y = top
  const body: ReactElement[] = []
  let lastStep = -1
  rows.forEach((r) => {
    if (r.step !== lastStep) { y += 18; body.push(<text key={`s${r.step}`} className="net-seq-step" x={14} y={y}>{`STEP ${r.step + 1} · ${scene.steps[r.step].short ?? scene.steps[r.step].title}`.toUpperCase()}</text>); lastStep = r.step; y += 16 }
    const a = colX(ids.indexOf(r.srcId)), b = colX(ids.indexOf(r.dstId)), c = color(r.kind)
    const dim = r.step > i ? 0.35 : 1
    body.push(
      <g key={r.no} opacity={dim}>
        <text className="net-seq-time" x={14} y={y + 4}>{r.at}</text>
        <line x1={a} y1={y - 6} x2={b} y2={y + 16} stroke={c} strokeWidth={1.8} markerEnd="url(#net-arrow)" style={{ color: c }} />
        <text className="net-seq-label" x={(a + b) / 2} y={y + 2} textAnchor="middle" style={{ fill: c }} transform={`rotate(${(Math.atan2(22, b - a) * 180) / Math.PI} ${(a + b) / 2} ${y + 5})`}>{r.label}</text>
      </g>,
    )
    y += ROW
  })
  const H = y + 20
  return (
    <svg className="net-svg seq" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sequence diagram of the packets">
      <defs><marker id="net-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L10,5 L0,9 z" fill="currentColor" /></marker></defs>
      {ids.map((id, k) => {
        const n = scene.nodes.find((x) => x.id === id)!; const [name, sub] = (n.label ?? id).split('\n')
        return <g key={id}><text className="net-name" x={colX(k)} y={26} textAnchor="middle">{name}</text><text className="net-sub" x={colX(k)} y={42} textAnchor="middle">{sub}</text><line className="net-lifeline" x1={colX(k)} y1={52} x2={colX(k)} y2={H - 10} /></g>
      })}
      {body}
    </svg>
  )
}

export function NetPanel({ scene, step, i, patch, svgRef, replay, still, go }: NetProps & { go: (n: number) => void }) {
  const [view, setView] = useState<'network' | 'sequence'>('network')
  const rows = useMemo(() => packetRows(scene), [scene])
  return (
    <div className="net-panel">
      <div className="net-tabs" role="tablist">
        <button role="tab" aria-selected={view === 'network'} className={view === 'network' ? 'on' : ''} onClick={() => setView('network')}>NETWORK</button>
        {rows.length > 0 && <button role="tab" aria-selected={view === 'sequence'} className={view === 'sequence' ? 'on' : ''} onClick={() => setView('sequence')}>SEQUENCE</button>}
        <span className="net-step">STEP {i + 1} · {(step.short ?? step.title).toUpperCase()}</span>
      </div>
      {view === 'network' ? <NetCanvas scene={scene} step={step} i={i} patch={patch} svgRef={svgRef} replay={replay} still={still} /> : <Sequence scene={scene} rows={rows} i={i} />}
      <PacketTable rows={rows} i={i} go={go} />
    </div>
  )
}

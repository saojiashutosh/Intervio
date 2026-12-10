import { useEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react'
import type { Flow, NodePatch, StageNode, StageScene, StageStep } from '../types'
import { iso, visibleAt } from './stage/geometry'
import { Icon } from './stage/icons'

/** Networking scenes: a blueprint canvas with line-art devices, protocol-coloured packets that travel along dashed links,
 *  a sequence (ladder) view and a table of every packet. Positions are isometric cells, like the rest of the Stage engine. */

const KIND_COLOR: Record<string, string> = { dns: '#3b82f6', tcp: '#22c55e', tls: '#14b8a6', request: '#f5b301', response: '#8b5cf6', ws: '#ec4899', event: '#ec4899', query: '#06b6d4', error: '#ef4444', write: '#34d399', fail: '#ef4444', sync: '#3b82f6', heartbeat: '#ec4899', token: '#14b8a6' }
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
/** Which line-art device stands for a node of the older diagrams, and which glyph (if any) tells a generic box what it does. */
function deviceFor(n: StageNode): { icon: string; glyph?: string } {
  if (n.kind === 'db') return { icon: 'db' }
  if (n.kind === 'crowd') return { icon: 'crowd' }
  const i = n.icon ?? ''
  if (['laptop', 'phone', 'router', 'rack', 'rack2', 'cloud', 'db', 'queue'].includes(i)) return { icon: i }
  if (i === 'server') return { icon: 'rack' }
  if (['balancer', 'shield', 'split'].includes(i)) return { icon: 'router' }
  if (['cloud', 'globe'].includes(i)) return { icon: 'cloud' }
  return { icon: 'box', glyph: i || undefined }
}

function Device({ icon, glyph, n }: { icon: string; glyph?: string; n?: number }): ReactElement {
  if (icon === 'phone') {
    const s = [iso(-0.3, 0.17, 10), iso(0.3, 0.17, 10), iso(0.3, 0.17, 56), iso(-0.3, 0.17, 56)]
    return <g><Box w={0.6} d={0.34} h={62} /><polygon className="net-glass" points={pts(s)} /><circle className="net-led" cx={iso(0, 0.17, 5).x} cy={iso(0, 0.17, 5).y} r={2} /></g>
  }
  if (icon === 'queue') {
    return <g><Box w={1.3} d={0.9} h={12} /><Box w={1.3} d={0.9} h={12} z={17} /><Box w={1.3} d={0.9} h={12} z={34} />{[6, 23, 40].map((z) => { const led = iso(0.5, 0.45, z); return <circle key={z} className="net-led" cx={led.x} cy={led.y} r={1.7} /> })}</g>
  }
  if (icon === 'crowd') {
    const m = Math.max(2, Math.min(n ?? 4, 5))
    return <g>{Array.from({ length: m }, (_, k) => { const x = (k - (m - 1) / 2) * 24, y = (k % 2) * 9; return <g key={k} transform={`translate(${x} ${y})`}><circle className="net-detail" cx={0} cy={-34} r={7} /><path className="net-detail" d="M-10,-6 q10,-24 20,0" /></g> })}</g>
  }
  if (icon === 'box') {
    return <g><Box w={0.95} d={0.95} h={36} />{glyph && <g className="net-glyph" transform="translate(0 -56)"><Icon name={glyph} size={22} /></g>}</g>
  }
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

/** How busy a device is, as a small bar under its name: green, amber, then red as it fills up. */
function LoadBar({ load, y }: { load: number; y: number }) {
  const v = Math.max(0, Math.min(100, load)), c = v >= 85 ? '#ef4444' : v >= 60 ? '#f5b301' : '#22c55e'
  return <g transform={`translate(0 ${y})`}><rect className="net-load-bg" x={-34} y={-4} width={68} height={7} rx={3} /><rect x={-34} y={-4} width={Math.max(3, 0.68 * v)} height={7} rx={3} style={{ fill: c }} /><text className="net-sub" x={42} y={4} textAnchor="start">{Math.round(v)}%</text></g>
}

export interface NetProps {
  scene: StageScene; step: StageStep; i: number; patch: Record<string, NodePatch>; svgRef: RefObject<SVGSVGElement | null>; replay: number; still: boolean; rate: number
}

/** One timeline for a step: each flow leaves when the one before it has arrived, unless it names its own start (delay).
 *  A flow without a label is drawn as small packets and can send several (n), one after another. */
function timeline(flows: Flow[]) {
  let t = 0.15
  const out: { f: Flow; begin: number; run: number }[] = []
  for (const f of flows) {
    const reps = f.label ? 1 : Math.min(f.n ?? 1, 4)
    const d = f.delay ?? t
    for (let k = 0; k < reps; k++) out.push({ f, begin: d + k * 0.5, run: f.label ? 1.25 : 1.1 })
    t = d + (reps - 1) * 0.5 + 1.25 + 0.2
  }
  return out
}

interface Cam { x: number; y: number; w: number; h: number }

/** Where the camera should look in a step: at the devices the packets pass through (or the ones that have something to say), a little closer
 *  than the whole picture. If those devices spread over most of the picture, the whole picture is shown. */
function cameraFor(scene: StageScene, step: StageStep, patch: Record<string, NodePatch>, full: Cam): Cam {
  const ids = new Set((step.flows ?? []).flatMap((f) => f.path))
  if (!ids.size) for (const [id, p] of Object.entries(step.set ?? {})) if (p.pill) ids.add(id)
  const pts = scene.nodes.filter((n) => ids.has(n.id)).map((n) => iso(patch[n.id]?.x ?? n.x, patch[n.id]?.y ?? n.y))
  if (!pts.length) return full
  const l = Math.min(...pts.map((p) => p.x)) - 110, r = Math.max(...pts.map((p) => p.x)) + 120
  const t = Math.min(...pts.map((p) => p.y)) - 160, b = Math.max(...pts.map((p) => p.y)) + 100
  const ar = full.w / full.h
  let w = r - l, h = b - t
  if (w / h < ar) w = h * ar
  w = Math.max(w, full.w * 0.6); h = w / ar
  if (w >= full.w * 0.88) return full
  return { x: (l + r) / 2 - w / 2, y: (t + b) / 2 - h / 2, w, h }
}

export function NetCanvas({ scene, step, i, patch, svgRef, replay, still, rate }: NetProps) {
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
  // the camera glides from where it was to where the step needs it (straight there when motion is reduced)
  const target = useMemo(() => cameraFor(scene, step, patch, box), [scene, step, patch, box])
  const [cam, setCam] = useState<Cam>(target)
  const camRef = useRef<Cam>(target)
  useEffect(() => {
    if (still || typeof requestAnimationFrame === 'undefined') { camRef.current = target; setCam(target); return }
    const from = camRef.current, t0 = performance.now(), dur = 900 / rate
    let raf = 0
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      const c = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, w: from.w + (target.w - from.w) * e, h: from.h + (target.h - from.h) * e }
      camRef.current = c; setCam(c)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, still])
  const flows = (step.flows ?? []).filter((f) => f.path.length >= 2)
  const tl = timeline(flows)
  const lit = new Map<string, { kind: string; begin: number }>()
  tl.forEach(({ f, begin }) => { for (let k = 1; k < f.path.length; k++) lit.set(`${f.path[k - 1]}|${f.path[k]}`, { kind: f.kind, begin }) })
  const busy = new Set(flows.flatMap((f) => f.path))
  const ordered = [...nodes].sort((a, b) => a.x + a.y - (b.x + b.y))
  const seg = (a: string, b: string) => lit.get(`${a}|${b}`) ?? lit.get(`${b}|${a}`)
  return (
    <svg ref={svgRef} className="net-svg" viewBox={`${cam.x} ${cam.y} ${cam.w} ${cam.h}`} role="img" aria-label={`${scene.title}, step ${i + 1}: ${step.title}`}>
      <defs>
        <pattern id="net-grid" width="56" height="32" patternUnits="userSpaceOnUse"><path d="M0 16 L28 0 M28 32 L56 16 M0 16 L28 32 M28 0 L56 16" className="net-gridline" /></pattern>
        <filter id="net-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <rect x={box.x - 400} y={box.y - 400} width={box.w + 800} height={box.h + 800} fill="url(#net-grid)" />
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
          <g key={n.id} className={`net-node st-${patch[n.id]?.status ?? 'ok'} ${shown ? '' : 'gone'} ${busy.has(n.id) ? 'busy' : flows.length ? 'idle' : ''}`} transform={`translate(${o.x} ${o.y})`} data-node={n.id}>
            <ellipse className="net-shadow" cx={0} cy={4} rx={54} ry={22} />
            <Device {...deviceFor(n)} n={n.n} />
            <text className="net-name" x={0} y={50} textAnchor="middle">{name}</text>
            {sub && <text className="net-sub" x={0} y={64} textAnchor="middle">{sub}</text>}
            {patch[n.id]?.status === 'down' && <path className="net-x" d="M-14,-46 L14,-18 M14,-46 L-14,-18" />}
            {patch[n.id]?.load != null && <LoadBar load={patch[n.id]!.load!} y={sub ? 80 : 66} />}
            {patch[n.id]?.pill && (() => { const text = patch[n.id]!.pill!.text, w = Math.min(300, Math.max(90, text.length * 6.7 + 22)); return <g className="net-pill" transform="translate(0 -96)"><rect x={-w / 2} y={-12} width={w} height={24} rx={4} /><text y={4} textAnchor="middle">{text}</text></g> })()}
          </g>
        )
      })}
      {/* arrival rings and the packets themselves */}
      <g key={`pk-${i}-${replay}-${rate}`}>
        {tl.map(({ f, begin, run }, k) => {
          const path = f.path.filter((id) => at(id)).map((id) => anchor(id, 20))
          if (path.length < 2) return null
          const d = 'M' + path.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')
          const last = path[path.length - 1]
          const w = Math.max(58, (f.label ?? '').length * 6.4 + 16), h = f.sub ? 30 : 20
          const c = color(f.kind)
          // a flow without a label is a small glowing packet
          if (!f.label) {
            if (still) return <circle key={k} cx={last.x} cy={last.y - 22} r={5.5} style={{ fill: c }} />
            return (
              <g key={k}>
                <ellipse className="net-ping" cx={last.x} cy={last.y + 6} rx={40} ry={18} style={{ stroke: c, animationDelay: `${begin + run}s` }} />
                <g opacity={0}>
                  <animateMotion path={d} dur={`${run / rate}s`} begin={`${begin / rate}s`} fill="freeze" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".5 0 .35 1" />
                  <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.9;1" dur={`${run / rate}s`} begin={`${begin / rate}s`} fill="freeze" />
                  <circle cy={-22} r={5.5} style={{ fill: c }} filter="url(#net-glow)" />
                </g>
              </g>
            )
          }
          if (still) return <g key={k} transform={`translate(${last.x} ${last.y - 26})`}><rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} className="net-packet" style={{ stroke: c }} /><text className="net-pk-label" y={f.sub ? -2 : 4} textAnchor="middle" style={{ fill: c }}>{f.label}</text></g>
          return (
            <g key={k}>
              <ellipse className="net-ping" cx={last.x} cy={last.y + 6} rx={40} ry={18} style={{ stroke: c, animationDelay: `${begin + run}s` }} />
              <g opacity={0}>
                <animateMotion path={d} dur={`${run / rate}s`} begin={`${begin / rate}s`} fill="freeze" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".5 0 .35 1" />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.92;1" dur={`${run / rate}s`} begin={`${begin / rate}s`} fill="freeze" />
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

export interface Row { no: number; step: number; at: string; src: string; dst: string; kind: string; proto: string; info: string; size: string; srcId: string; dstId: string; label: string; hex?: string; layers?: Flow['layers'] }

/** Every labelled packet of the lesson, in order, with who sent it to whom. */
export function packetRows(scene: StageScene): Row[] {
  const ip = (id: string) => { const n = scene.nodes.find((x) => x.id === id); const l = (n?.label ?? id).split('\n'); return l[1] ?? l[0] }
  const rows: Row[] = []
  scene.steps.forEach((st, s) => (st.flows ?? []).forEach((f) => {
    if (!f.label) return
    rows.push({ no: rows.length + 1, step: s, at: f.at ?? '', src: ip(f.path[0]), dst: ip(f.path[f.path.length - 1]), kind: f.kind, proto: f.kind === 'request' || f.kind === 'response' || f.kind === 'error' ? 'HTTP' : f.kind === 'event' ? 'WS/SSE' : f.kind === 'query' ? 'SQL' : f.kind.toUpperCase(), info: f.info ?? f.label, size: f.size ?? '', srcId: f.path[0], dstId: f.path[f.path.length - 1], label: f.label, hex: f.hex, layers: f.layers })
  }))
  return rows
}

const LAYER_COLORS = ['#60a5fa', '#34d399', '#f5b301', '#c084fc', '#f472b6']

/** One packet taken apart: the layers on the left, every byte on the right. Hover a layer to light up exactly its bytes. */
export function DecodePanel({ row }: { row: Row }) {
  const [hover, setHover] = useState<number | null>(null)
  const bytes = useMemo(() => (row.hex ?? '').match(/../g) ?? [], [row.hex])
  const layers = row.layers ?? []
  const layerOf = (b: number) => layers.findIndex((l) => b >= l.start && b < l.start + l.len)
  const lines: ReactElement[] = []
  for (let o = 0; o < bytes.length; o += 16) {
    const chunk = bytes.slice(o, o + 16)
    lines.push(
      <div className="net-hexline" key={o}>
        <span className="net-off">{o.toString(16).padStart(4, '0')}</span>
        <span className="net-bytes">{chunk.map((h, k) => { const li = layerOf(o + k); return <span key={k} className={`net-byte ${hover !== null && hover !== li ? 'dim' : ''}`} style={li >= 0 ? { color: LAYER_COLORS[li % LAYER_COLORS.length] } : undefined}>{h}</span> })}</span>
        <span className="net-ascii">{chunk.map((h, k) => { const v = parseInt(h, 16); return <span key={k} className={hover !== null && hover !== layerOf(o + k) ? 'dim' : ''}>{v >= 32 && v < 127 ? String.fromCharCode(v) : '.'}</span> })}</span>
      </div>,
    )
  }
  return (
    <div className="net-decode" aria-label={`Decoded packet ${row.no}: ${row.info}`}>
      <div className="net-decode-head"><b>PACKET {row.no}</b><span>{row.info}</span><span>{bytes.length} bytes</span></div>
      <div className="net-decode-body">
        <div className="net-layers">
          {layers.map((l, k) => (
            <div key={l.name} className={`net-layer ${hover === k ? 'on' : ''}`} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(k)} onBlur={() => setHover(null)} tabIndex={0} style={{ borderLeftColor: LAYER_COLORS[k % LAYER_COLORS.length] }}>
              <div className="net-layer-name"><b>{l.name}</b><span>bytes {l.start}–{l.start + l.len - 1}</span></div>
              <dl>{l.fields.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
            </div>
          ))}
        </div>
        <div className="net-hex" role="group" aria-label="The packet's bytes">{lines}</div>
      </div>
    </div>
  )
}

export function PacketTable({ rows, i, go, sel, pick }: { rows: Row[]; i: number; go: (step: number) => void; sel: number | null; pick: (no: number) => void }) {
  if (!rows.length) return null
  return (
    <div className="net-table-wrap">
      <div className="net-table-head"><b>PACKET FLOW</b>{['dns', 'tcp', 'tls', 'request', 'response', 'event', 'query', 'error'].filter((k) => rows.some((r) => r.kind === k)).map((k) => <span key={k}><i style={{ background: color(k) }} />{k === 'request' ? 'Request' : k === 'response' ? 'Response' : k === 'event' ? 'Event / frame' : k === 'query' ? 'DB query' : k === 'error' ? 'Error' : k.toUpperCase()}</span>)}</div>
      <table className="net-table">
        <thead><tr><th>No.</th><th>Time</th><th>Source</th><th>Destination</th><th>Protocol</th><th>Info</th><th>Size</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.no} className={`${r.step === i ? 'now' : r.step < i ? 'past' : 'next'} ${sel === r.no ? 'sel' : ''}`} onClick={() => { go(r.step); pick(r.no) }}>
              <td><span className="net-no" style={{ background: color(r.kind) }}>{r.no}</span></td><td>{r.at}</td><td>{r.src}</td><td>{r.dst}</td><td>{r.proto}</td><td>{r.info}{r.hex && <em className="net-has-bytes" title="Click to take this packet apart"> ▸ bytes</em>}</td><td>{r.size}</td>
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

export function NetPanel({ scene, step, i, patch, svgRef, replay, still, rate, go }: NetProps & { go: (n: number) => void }) {
  const [view, setView] = useState<'network' | 'sequence'>('network')
  const rows = useMemo(() => packetRows(scene), [scene])
  const [sel, setSel] = useState<number | null>(null)
  const picked = rows.find((r) => r.no === sel && r.hex)
  return (
    <div className="net-panel">
      <div className="net-tabs" role="tablist">
        <button role="tab" aria-selected={view === 'network'} className={view === 'network' ? 'on' : ''} onClick={() => setView('network')}>NETWORK</button>
        {rows.length > 0 && <button role="tab" aria-selected={view === 'sequence'} className={view === 'sequence' ? 'on' : ''} onClick={() => setView('sequence')}>SEQUENCE</button>}
        <span className="net-step">STEP {i + 1} · {(step.short ?? step.title).toUpperCase()}</span>
      </div>
      <ul className="sr-only" aria-label="What the diagram shows at this step">
        {scene.nodes.filter((n) => visibleAt(n, patch[n.id], i)).map((n) => <li key={n.id}>{[(patch[n.id]?.label ?? n.label ?? n.id).split('\n')[0], patch[n.id]?.status && patch[n.id]!.status !== 'ok' ? patch[n.id]!.status : '', patch[n.id]?.pill?.text ?? ''].filter(Boolean).join(': ')}</li>)}
      </ul>
      {view === 'network' ? <NetCanvas scene={scene} step={step} i={i} patch={patch} svgRef={svgRef} replay={replay} still={still} rate={rate} /> : <Sequence scene={scene} rows={rows} i={i} />}
      {rows.length === 0 && scene.legend.length > 0 && <ul className="net-legend" aria-label="Legend">{scene.legend.map((l) => <li key={l.kind}><i style={{ background: color(l.kind) }} />{l.label}</li>)}</ul>}
      <PacketTable rows={rows} i={i} go={go} sel={sel} pick={(no) => setSel((s) => (s === no ? null : no))} />
      {picked && <DecodePanel row={picked} />}
    </div>
  )
}

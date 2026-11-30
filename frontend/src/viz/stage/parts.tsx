import { useState } from 'react'
import type { NodePatch, StageNode, Tone } from '../../types'
import { Icon } from './icons'
import { CROWD_D, CROWD_W, HEIGHT, SHAPES, SLAB_H, SLOT, GRID_SP, UX, UY, heightOf, iso, pillWidth, shapeOf } from './geometry'

const PEOPLE: Tone[] = ['blue', 'orange', 'green', 'purple', 'yellow']

function lines(label: string) {
  if (label.includes('\n')) return label.split('\n')
  if (label.length > 11 && label.includes(' ')) {
    const mid = label.length / 2
    let best = -1
    for (let i = 0; i < label.length; i++) if (label[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i
    return [label.slice(0, best), label.slice(best + 1)]
  }
  return [label]
}

/** A rounded label that floats next to a node: optional icon, optional load bar. */
export function PillView({ text, tone = 'grey', icon, load, x = 0, y = 0 }: { text: string; tone?: Tone; icon?: string; load?: number; x?: number; y?: number }) {
  const bar = load !== undefined
  const w = pillWidth(text, icon, bar)
  const h = 22
  const lc = load === undefined ? '' : load >= 85 ? 'bad' : load >= 60 ? 'warn' : 'good'
  const left = -w / 2
  return (
    <g className={`pill tone-${tone}`} transform={`translate(${x} ${y})`}>
      <rect className="pill-bg" x={left} y={-h / 2} width={w} height={h} rx={h / 2} />
      {icon && <Icon name={icon} size={13} x={left + 14} y={0} />}
      {bar && (
        <>
          <rect className="meter-bg" x={left + 12 + (icon ? 17 : 0)} y={-3} width={40} height={6} rx={3} />
          <rect className={`meter ${lc}`} x={left + 12 + (icon ? 17 : 0)} y={-3} width={Math.max(2, 0.4 * Math.min(100, load))} height={6} rx={3} />
        </>
      )}
      <text className="pill-text" x={bar ? left + 12 + (icon ? 17 : 0) + 46 + (w - 18 - (icon ? 17 : 0) - 50) / 2 : left + (icon ? 17 : 0) + (w - (icon ? 17 : 0)) / 2} y={4} textAnchor="middle">{text}</text>
    </g>
  )
}

/** A low slab with its value on top: one cell of an array, one plate of a stack, one item waiting in a queue. */
function Block({ label, icon }: { label: string; icon: string }) {
  const H = SHAPES[icon].h, k = icon === 'cell' ? 0.82 : 0.95
  const x = UX * k, y = UY * k
  return (
    <g>
      <polygon className="f-left" points={`${-x},${-H} 0,${-H + y} 0,${y} ${-x},0`} />
      <polygon className="f-right" points={`0,${-H + y} ${x},${-H} ${x},0 0,${y}`} />
      <polygon className="f-top" points={`0,${-H - y} ${x},${-H} 0,${-H + y} ${-x},${-H}`} />
      <polygon className="cube-outline" points={`0,${-H - y} ${x},${-H} ${x},0 0,${y} ${-x},0 ${-x},${-H}`} />
      <text className="node-text block-text" x={0} y={-H + 5} textAnchor="middle">{label}</text>
    </g>
  )
}

/** A flat list item: a rounded rectangle with its value. Used for the rows of a stack and the places of a queue. */
function Tile({ label }: { label: string }) {
  const W = 52, H = 34
  return (
    <g>
      <rect className="f-left" x={-W} y={-H + 4} width={W * 2} height={H} rx={7} />
      <rect className="f-top" x={-W} y={-H} width={W * 2} height={H - 2} rx={7} />
      <rect className="cube-outline" x={-W} y={-H} width={W * 2} height={H - 2} rx={7} />
      <text className="node-text block-text" x={0} y={-H / 2 + (label.length <= 2 ? 7 : 5)} textAnchor="middle" style={{ fontSize: label.length <= 2 ? 19 : label.length <= 7 ? 14 : 10.5 }}>{label}</text>
    </g>
  )
}

/** A thick block with its value on the front face, so every item in a pile can be read, not just the top one. `cubelet` is the small version used for the nodes of a tree. */
function Crate({ label, small = false }: { label: string; small?: boolean }) {
  const H = small ? SHAPES.cubelet.h : SHAPES.crate.h, k = small ? 0.5 : 0.95, x = UX * k, y = UY * k
  const slope = (Math.atan2(y, x) * 180) / Math.PI
  const size = small ? (label.length > 3 ? 9 : label.length > 1 ? 11.5 : 14) : label.length > 5 ? 10 : undefined
  return (
    <g>
      <polygon className="f-left" points={`${-x},${-H} 0,${-H + y} 0,${y} ${-x},0`} />
      <polygon className="f-right" points={`0,${-H + y} ${x},${-H} ${x},0 0,${y}`} />
      <polygon className="f-top" points={`0,${-H - y} ${x},${-H} 0,${-H + y} ${-x},${-H}`} />
      <polygon className="cube-outline" points={`0,${-H - y} ${x},${-H} ${x},0 0,${y} ${-x},0 ${-x},${-H}`} />
      <text className="node-text block-text" textAnchor="middle" style={size ? { fontSize: size } : undefined} transform={`translate(${-x / 2} ${-H / 2 + y / 2 + (small ? 4 : 5)}) skewY(${slope})`}>{label}</text>
    </g>
  )
}

/** A round node, lit from the top left: a tree node, a graph vertex or a heap entry. */
function Ball({ label }: { label: string }) {
  return (
    <g>
      <circle className="f-left ball-body" cx={0} cy={-26} r={25} />
      <circle className="f-top ball-light" cx={-4} cy={-30} r={19} />
      <circle className="cube-outline" cx={0} cy={-26} r={25} />
      <text className="node-text ball-text" x={0} y={-21} textAnchor="middle">{label}</text>
    </g>
  )
}

function Cube({ label, icon }: { label: string; icon?: string }) {
  if (icon === 'cell' || icon === 'plate') return <Block label={label} icon={icon} />
  if (icon === 'crate') return <Crate label={label} />
  if (icon === 'cubelet') return <Crate label={label} small />
  if (icon === 'tile') return <Tile label={label} />
  if (icon === 'ball') return <Ball label={label} />
  const H = HEIGHT.cube
  const ls = lines(label)
  const ys = ls.length === 1 ? [5] : [-3, 11]
  const rack = icon === 'server' || icon === 'cpu'
  return (
    <g>
      <polygon className="f-left" points={`${-UX},${-H} 0,${-H + UY} 0,${UY} ${-UX},0`} />
      <polygon className="f-right" points={`0,${-H + UY} ${UX},${-H} ${UX},0 0,${UY}`} />
      <polygon className="f-top" points={`0,${-H - UY} ${UX},${-H} 0,${-H + UY} ${-UX},${-H}`} />
      <path className="cube-edge" d={`M${-UX},${-H} L0,${-H + UY} L${UX},${-H} M0,${-H + UY} L0,${UY}`} />
      <polygon className="cube-outline" points={`0,${-H - UY} ${UX},${-H} ${UX},0 0,${UY} ${-UX},0 ${-UX},${-H}`} />
      {rack && <Leds />}
      {icon === 'queue' && <Belt />}
      {icon === 'cloud' && <Puffs />}
      {icon && <g className={icon === 'gear' ? 'icon-spin' : icon === 'bolt' ? 'icon-zap' : ''}><Icon name={icon} size={22} x={0} y={-H} /></g>}
      <text className="node-text" textAnchor="middle">
        {ls.map((l, i) => <tspan key={i} x={0} y={ys[i]}>{l}</tspan>)}
      </text>
    </g>
  )
}

/** Status lights on a server's right face: they blink out of step, like a rack. */
function Leds() {
  return (
    <g className="leds">
      {[0, 1, 2].map((k) => {
        const x = 14 + k * 11
        return <circle key={k} className={`led led-${k}`} cx={x} cy={UY - x * (UY / UX) - 7} r={2.3} />
      })}
    </g>
  )
}

/** A conveyor on the top face: small blocks slide along it, the way a queue hands out work in order. */
function Belt() {
  return (
    <g className="belt" transform={`translate(0 ${-HEIGHT.cube + 2})`}>
      {[0, 1, 2].map((k) => (
        <polygon key={k} className={`belt-item belt-${k}`} points="-6,0 0,-3.5 6,0 0,3.5" />
      ))}
    </g>
  )
}

/** Two puffs on the top face so a cloud service reads as a cloud. */
function Puffs() {
  const y = -HEIGHT.cube
  return (
    <g className="puffs">
      <circle className="puff" cx={-24} cy={y - 8} r={7} /><circle className="puff" cx={26} cy={y - 6} r={6} />
    </g>
  )
}

function Cylinder({ icon }: { icon?: string }) {
  const H = HEIGHT.db, rx = 42, ry = 21
  return (
    <g>
      <path className="f-left" d={`M${-rx},${-H} v${H} a${rx},${ry} 0 0 0 ${rx * 2},0 v${-H} z`} />
      <ellipse className="f-top" cx={0} cy={-H} rx={rx} ry={ry} />
      {icon && <Icon name={icon} size={22} x={0} y={-H + 2} />}
    </g>
  )
}

function Slab({ w, d, z, cls }: { w: number; d: number; z: number; cls: string }) {
  const a = iso(-w / 2, -d / 2, z), b = iso(w / 2, -d / 2, z), c = iso(w / 2, d / 2, z), e = iso(-w / 2, d / 2, z)
  const c0 = iso(w / 2, d / 2, 0), e0 = iso(-w / 2, d / 2, 0), b0 = iso(w / 2, -d / 2, 0)
  return (
    <g>
      <polygon className="f-left" points={`${e.x},${e.y} ${c.x},${c.y} ${c0.x},${c0.y} ${e0.x},${e0.y}`} />
      <polygon className="f-right" points={`${c.x},${c.y} ${b.x},${b.y} ${b0.x},${b0.y} ${c0.x},${c0.y}`} />
      <polygon className={cls} points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${e.x},${e.y}`} />
    </g>
  )
}

function Crowd({ n = 9, w = CROWD_W, d = CROWD_D }: { n?: number; w?: number; d?: number }) {
  const cols = Math.ceil(Math.sqrt(n * 1.3)), rows = Math.ceil(n / cols)
  const ppl: { x: number; y: number; t: Tone }[] = []
  for (let i = 0; i < n; i++) {
    const cx = i % cols, cy = Math.floor(i / cols)
    const p = iso(((cx + 0.5) / cols - 0.5) * (w * 0.8), ((cy + 0.5) / rows - 0.5) * (d * 0.8), 12)
    ppl.push({ x: p.x, y: p.y, t: PEOPLE[(i * 2 + cy) % PEOPLE.length] })
  }
  ppl.sort((a, b) => a.y - b.y)
  return (
    <g>
      <Slab w={w} d={d} z={12} cls="f-top slab" />
      {ppl.map((p, i) => (
        <g key={i} className={`tone-${p.t}`} transform={`translate(${p.x} ${p.y})`}>
          <rect className="f-right person" x={-4.5} y={-17} width={9} height={17} rx={4} />
          <circle className="f-top person" cx={0} cy={-22} r={5} />
        </g>
      ))}
    </g>
  )
}

function Device({ icon }: { icon?: string }) {
  const phone = icon === 'phone'
  const hw = phone ? 0.16 : 0.42, ht = phone ? 46 : 34
  const p = (dx: number, z: number) => iso(dx, -0.12, 8 + z)
  const q = [p(-hw, 0), p(hw, 0), p(hw, ht), p(-hw, ht)]
  return (
    <g>
      <Slab w={phone ? 0.9 : 1.4} d={phone ? 0.9 : 1} z={8} cls="f-top slab" />
      <polygon className="screen" points={q.map((v) => `${v.x},${v.y}`).join(' ')} />
      <line className="screen-line" x1={q[0].x + 4} y1={q[0].y - ht * 0.3} x2={q[1].x - 4} y2={q[1].y - ht * 0.3 - 1.5} />
      <line className="screen-line" x1={q[0].x + 4} y1={q[0].y - ht * 0.55} x2={(q[0].x + q[1].x) / 2} y2={q[0].y - ht * 0.55 + 4} />
    </g>
  )
}

/** The container of a stack: a column that is closed at the bottom and open at the top. `wall` is its height in px. Items are flat tiles standing one above another. */
function Well({ wall = 120, label }: { wall?: number; label?: string }) {
  const W = 66
  return (
    <g className="well">
      <rect className="well-fill" x={-W} y={-wall} width={W * 2} height={wall + 6} rx={4} />
      <path className="well-rim" d={`M${-W},${-wall} L${-W},6 L${W},6 L${W},${-wall}`} />
      <g className="well-ends">
        <path className="well-arrow" d={`M${W + 24},${-wall + 6} L${W + 24},${-wall + 30} M${W + 16},${-wall + 22} L${W + 24},${-wall + 31} L${W + 32},${-wall + 22}`} />
        <path className="well-arrow" d={`M${W + 66},${-wall + 31} L${W + 66},${-wall + 7} M${W + 58},${-wall + 15} L${W + 66},${-wall + 6} L${W + 74},${-wall + 15}`} />
        <text className="zone-text" x={W + 24} y={-wall} textAnchor="middle">push</text>
        <text className="zone-text" x={W + 66} y={-wall} textAnchor="middle">pop</text>
      </g>
      {label && <text className="zone-text" x={0} y={26} textAnchor="middle">{label}</text>}
    </g>
  )
}

/** The container of a queue or a deque: a pipe with an open end on each side. Items are flat tiles in a row. `arrows`: -1 items move left, 1 right, 2 both ways, 0 none. */
function Lane({ w = 8, arrows = 1, label }: { w?: number; arrows?: number; label?: string }) {
  const L = (w * UX) / 2, top = -42, bot = 8
  const ends = (label ?? '').split('|')
  const arrow = (x: number, dir: 1 | -1) => `M${x - 12 * dir},-17 L${x + 12 * dir},-17 M${x + 4 * dir},-25 L${x + 12 * dir},-17 L${x + 4 * dir},-9`
  return (
    <g className="lane">
      <rect className="lane-fill" x={-L} y={top} width={L * 2} height={bot - top} />
      <path className="lane-rim" d={`M${-L},${top} L${L},${top} M${-L},${bot} L${L},${bot}`} />
      {arrows !== 0 && (
        <g className="lane-arrows">
          {arrows === 2
            ? <><path d={arrow(-L - 22, -1)} /><path d={arrow(-L - 22, 1)} transform="translate(0 0)" /><path d={arrow(L + 22, 1)} /><path d={arrow(L + 22, -1)} /></>
            : <><path d={arrow(-L - 22, arrows < 0 ? -1 : 1)} /><path d={arrow(L + 22, arrows < 0 ? -1 : 1)} /></>}
        </g>
      )}
      {ends[0] && <text className="zone-text" x={-L} y={30} textAnchor="start">{ends[0]}</text>}
      {ends[1] && <text className="zone-text" x={L} y={30} textAnchor="end">{ends[1]}</text>}
    </g>
  )
}

/** A raised slab on the floor: the platform a pile of blocks stands on (icon "platform"), a low tray beside it (icon "tray"), or a memory strip (icon "strip": `n` recessed slots in a row, numbered along the front edge, with a striped end). Blocks rest on top at z = the slab's thickness. */
function SlabZone({ kind, w = 2.4, h = 2.4, n = 0, rows = 0, label }: { kind: 'platform' | 'tray' | 'strip'; w?: number; h?: number; n?: number; rows?: number; label?: string }) {
  const H = SLAB_H[kind]
  const pts = (a: number, b: number) => [iso(-a / 2, -b / 2, H), iso(a / 2, -b / 2, H), iso(a / 2, b / 2, H), iso(-a / 2, b / 2, H)].map((p) => `${p.x},${p.y}`).join(' ')
  const front = iso(w / 2, h / 2, 0), mid = iso(0, 0, H)
  const strip = kind === 'strip'
  const slotX = (k: number) => (k - (n - 1) / 2) * SLOT
  const slope = (Math.atan2(UY, UX) * 180) / Math.PI
  const capId = 'hatch-cap'
  return (
    <g>
      <Slab w={w} d={h} z={H} cls="f-top slab" />
      {strip && (
        <>
          <defs>
            <pattern id={capId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" className="cap-bg" /><rect width="3.4" height="7" className="cap-stripe" /></pattern>
          </defs>
          {/* the striped end cap: the short face at the right-hand end */}
          <polygon className="slab-cap" fill={`url(#${capId})`} points={[iso(w / 2, h / 2, H), iso(w / 2, -h / 2, H), iso(w / 2, -h / 2, 0), iso(w / 2, h / 2, 0)].map((p) => `${p.x},${p.y}`).join(' ')} />
          {Array.from({ length: n }, (_, k) => {
            const s = 0.86 / 2, c = slotX(k)
            const q = [iso(c - s, -s, H), iso(c + s, -s, H), iso(c + s, s, H), iso(c - s, s, H)]
            const t = iso(c - 0.3, h / 2, H * 0.5)
            return (
              <g key={k}>
                <polygon className="slab-slot solid" points={q.map((p) => `${p.x},${p.y}`).join(' ')} />
                <text className="slab-index" transform={`translate(${t.x} ${t.y + 3}) skewY(${slope})`} textAnchor="middle">{k}</text>
              </g>
            )
          })}
        </>
      )}
      {kind === 'platform' && !(n > 0 && rows > 0) && <polygon className="slab-slot" points={pts(w - 0.7, h - 0.7)} />}
      {/* a grid platform (n columns, `rows` rows): one recessed square per cell, in a checkerboard */}
      {kind === 'platform' && n > 0 && rows > 0 && Array.from({ length: rows * n }, (_, k) => {
        const r = Math.floor(k / n), c = k % n
        const cx = (c - (n - 1) / 2) * GRID_SP, cy = (r - (rows - 1) / 2) * GRID_SP, s = GRID_SP * 0.46
        const q = [iso(cx - s, cy - s, H), iso(cx + s, cy - s, H), iso(cx + s, cy + s, H), iso(cx - s, cy + s, H)]
        return <polygon key={k} className={`slab-slot solid ${(r + c) % 2 ? 'alt' : ''}`} points={q.map((p) => `${p.x},${p.y}`).join(' ')} />
      })}
      {label && kind !== 'tray' && <text className="zone-text slab-label" x={front.x - (front.x - iso(-w / 2, h / 2, 0).x) / 2} y={front.y + 17} textAnchor="middle">{label}</text>}
      {label && kind === 'tray' && <text className="zone-text slab-label" x={mid.x} y={mid.y + 4} textAnchor="middle">{label}</text>}
    </g>
  )
}

function Zone({ w = 3, h = 3, label }: { w?: number; h?: number; label?: string }) {
  const a = iso(-w / 2, -h / 2), b = iso(w / 2, -h / 2), c = iso(w / 2, h / 2), e = iso(-w / 2, h / 2)
  return (
    <g>
      <polygon className="zone" points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${e.x},${e.y}`} />
      {label && <text className="zone-text" x={c.x - ((c.x - e.x) / 2)} y={c.y + 15} textAnchor="middle">{label}</text>}
    </g>
  )
}

function Ring({ r = 2 }: { r?: number }) {
  return (
    <g>
      <ellipse className="ring-wide" cx={0} cy={0} rx={r * UX * Math.SQRT2} ry={r * UY * Math.SQRT2} />
      <ellipse className="ring-thin" cx={0} cy={0} rx={r * UX * Math.SQRT2} ry={r * UY * Math.SQRT2} />
    </g>
  )
}

function Dot({ label }: { label?: string }) {
  return (
    <g>
      <ellipse className="dot-shadow" cx={0} cy={2} rx={9} ry={4.5} />
      <circle className="f-top dot" cx={0} cy={-7} r={7.5} />
      {label && <text className="dot-text" x={0} y={-20} textAnchor="middle">{label}</text>}
    </g>
  )
}

/** One node at its current position, with its status, pill and load meter. Everything is drawn around (0, 0) = floor centre. */
/** A node that has just moved a long way in an arc: where it came from (screen px relative to where it is now), how high it flies and how long it takes. */
export interface Hop { dx: number; dy: number; lift: number; dur: number; key: number }
/** A block under one that has just landed: how far it is pressed down (a fraction of its height) and when, in seconds after the step starts. */
export interface Press { amp: number; delay: number; key: number }

export function NodeView({ node, patch, shown, x, y, z = 0, active = false, order = 0, appearIdx, leaveIdx, pulseKey, hop, press }: { node: StageNode; patch?: NodePatch; shown: boolean; x: number; y: number; z?: number; active?: boolean; order?: number; appearIdx?: number; leaveIdx?: number; pulseKey?: number; hop?: Hop; press?: Press }) {
  const o = iso(x, y, z)
  // The first entrance animation is only for the first entrance: once it has played the class is dropped, so a node that React moves in the DOM (it re-sorts nodes front to back) does not fade in again.
  const [entered, setEntered] = useState(false)
  const tone = patch?.tone ?? node.tone ?? 'blue'
  const status = patch?.status ?? 'ok'
  const label = patch?.label ?? node.label
  const H = heightOf(node)
  const shape = shapeOf(node)
  const top = shape ? -H - 24 : node.kind === 'cube' ? -H - UY - 18 : node.kind === 'db' ? -H - 21 - 18 : -H - 54
  const below = node.kind === 'db' ? 21 + 16 : node.kind === 'crowd' || node.kind === 'device' ? 40 : 0
  const pill = patch?.pill
  const base = node.icon === 'ball' ? { cx: 0, cy: 0, rx: 32, ry: 15 } : node.kind === 'db' ? { cx: 0, cy: 0, rx: 44, ry: 20 } : node.kind === 'device' ? { cx: 0, cy: 0, rx: 50, ry: 22 } : { cx: 0, cy: 0, rx: 56, ry: 29 }
  const solid = (node.kind === 'cube' || node.kind === 'db' || node.kind === 'device') && z === 0 && node.icon !== 'tile'
  const delay = (Array.from(node.id).reduce((acc, c) => acc + c.charCodeAt(0), 0) % 30) / 10
  const showDown = status === 'down' && !pill
  const tile = node.icon === 'tile'
  const [ex, ey] = node.enter ?? (tile ? [0, -80] : [0, -26])
  const [lx, ly] = node.exit ?? (tile ? [0, -80] : [0, 0])
  const motionVars = { '--ex': `${ex}px`, '--ey': `${ey}px`, '--lx': `${lx}px`, '--ly': `${ly}px`, '--ld': `${Math.min(leaveIdx ?? 0, 4) * 0.4}s` } as React.CSSProperties
  return (
    <g className={`node kind-${node.kind} tone-${tone} st-${status} ${shown ? '' : 'gone'}`} style={{ transform: `translate(${o.x}px, ${o.y}px)`, ...(hop ? { transition: 'none' } : null), ...motionVars }} data-node={node.id}>
      <g className={`enter ${entered ? 'entered' : ''}`} onAnimationEnd={(e) => { if (e.target === e.currentTarget) setEntered(true) }} style={{ animationDelay: `${appearIdx !== undefined ? Math.min(appearIdx, 4) * 0.4 : Math.min(order * 0.07, 0.8)}s` }}>
      {/* A node that flies in an arc jumps to its new place at once; this wrapper puts it back at the old place and flies it across (sideways) and up and down (lift) separately, so the path curves. */}
      <g key={hop ? `hop-${hop.key}` : 'rest'} className={hop ? 'hop-x' : undefined} style={hop ? ({ '--hx': `${-hop.dx}px`, '--hy': `${-hop.dy}px`, '--hd': `${hop.dur}s` } as React.CSSProperties) : undefined}>
      <g className={hop ? 'hop-y' : undefined} style={hop ? ({ '--hl': `${hop.lift}px`, '--hd': `${hop.dur}s` } as React.CSSProperties) : undefined}>
      {node.kind === 'zone' && node.icon === 'well' && <Well wall={node.r} label={label} />}
      {node.kind === 'zone' && node.icon === 'lane' && <Lane w={node.w} arrows={node.n} label={label} />}
      {node.kind === 'zone' && (node.icon === 'platform' || node.icon === 'tray' || node.icon === 'strip') && <SlabZone kind={node.icon} w={node.w} h={node.h} n={node.n} rows={node.r} label={label} />}
      {node.kind === 'zone' && node.icon !== 'well' && node.icon !== 'lane' && node.icon !== 'platform' && node.icon !== 'tray' && node.icon !== 'strip' && <Zone w={node.w} h={node.h} label={label} />}
      {node.kind === 'ring' && <Ring r={node.r} />}
      {solid && <ellipse className="ground-shadow" cx={0} cy={base.cy} rx={base.rx} ry={base.ry} />}
      {solid && active && <ellipse className="active-ring" cx={0} cy={base.cy} rx={base.rx + 4} ry={base.ry + 2} />}
      <g key={pulseKey !== undefined ? `pulse-${pulseKey}` : press ? `press-${press.key}` : 'still'} className={`${solid ? 'bob' : ''} ${pulseKey !== undefined ? 'pulse' : ''} ${hop ? 'land' : ''} ${press && !hop ? 'press' : ''}`} style={solid ? { animationDelay: `-${delay}s` } : hop ? ({ '--hd': `${hop.dur}s` } as React.CSSProperties) : press ? ({ '--pa': press.amp, '--pd': `${press.delay}s` } as React.CSSProperties) : undefined}>
        {node.kind === 'cube' && <Cube label={label ?? ''} icon={node.icon} />}
        {node.kind === 'db' && <Cylinder icon={node.icon ?? 'db'} />}
        {node.kind === 'crowd' && <Crowd n={node.n} w={node.w} d={node.h} />}
        {node.kind === 'device' && <Device icon={node.icon} />}
        {node.kind === 'dot' && <Dot label={label} />}
      </g>
      {status === 'down' && node.kind !== 'dot' && (
        <g className="x-mark" transform={`translate(0 ${-H * 0.45})`}>
          <path d="M-15,-15 L15,15 M15,-15 L-15,15" />
        </g>
      )}
      {(node.kind === 'db' || node.kind === 'crowd' || node.kind === 'device') && label && (
        <PillView text={label} tone="grey" icon={node.kind === 'crowd' ? 'users' : node.kind === 'device' ? 'user' : 'db'} y={below} />
      )}
      {patch?.load != null && <PillView text={`${Math.round(patch.load)}%`} icon="cpu" load={patch.load} y={top - (pill ? 26 : 0)} tone="grey" />}
      {pill && <PillView text={pill.text} tone={pill.tone} icon={pill.icon} y={top} />}
      {showDown && <PillView text="down" tone="red" icon="alert" y={top} />}
      </g>
      </g>
      </g>
    </g>
  )
}

/** A packet that follows a polyline, then waits, then repeats. Uses SVG animation so it needs no script per frame. */
export function Packet({ pts, kind, begin, move, gap, still }: { pts: { x: number; y: number }[]; kind: string; begin: number; move: number; gap: number; still?: boolean }) {
  if (pts.length < 2) return null
  if (still) {
    const m = pts[Math.floor((pts.length - 1) / 2)], n = pts[Math.floor((pts.length - 1) / 2) + 1]
    return <circle className={`packet pk-${kind}`} cx={(m.x + n.x) / 2} cy={(m.y + n.y) / 2} r={6} />
  }
  const d = 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')
  const total = move + gap
  const f = move / total
  return (
    <circle className={`packet pk-${kind}`} r={6} opacity={0}>
      <animateMotion path={d} dur={`${total}s`} begin={`${begin}s`} repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes={`0;${f.toFixed(3)};1`} />
      <animate attributeName="opacity" values="0;1;1;0;0" keyTimes={`0;${(f * 0.06).toFixed(3)};${(f * 0.94).toFixed(3)};${f.toFixed(3)};1`} dur={`${total}s`} begin={`${begin}s`} repeatCount="indefinite" />
    </circle>
  )
}

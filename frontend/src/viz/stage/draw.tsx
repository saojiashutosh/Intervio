import { useSyncExternalStore, type CSSProperties } from 'react'
import type { ClassMember, NodePatch, Pill, StageNode, StageScene, TableRow } from '../../types'
import { Icon } from './icons'

/**
 * The flat drawing parts every non-isometric view is made of: a component card (ComponentContainer's member), the status note under it
 * (StateIndicator), a labelled arrow with rounded corners (FlowArrow), and a database table card (DatabaseTable). The architecture diagram,
 * the sequence diagram, the state diagram and the pipeline all draw with these, so they share one look: same colours, borders, type and motion.
 * Packets are drawn by `Packet` in ./parts, which runs on the same animation clock as the player.
 */
export interface Pt { x: number; y: number }
export interface Box { id: string; cx: number; cy: number; w: number; h: number; zone: boolean }

export const TONE_ICON: Record<string, string> = { green: 'check', red: 'alert', orange: 'alert', yellow: 'clock', blue: 'bolt' }
/** A card shows its note (what this step does to it) in a status row at the bottom, so notes never cover the arrows between cards. */
export const STRIP = 22

/** On a phone-width screen pictures become one column (or a narrow set of columns), so text stays full size instead of scrolling sideways. */
export const NARROW = '(max-width: 760px)'
export function useNarrow() {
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
export function rounded(pts: Pt[], r = 9) {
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

/** The arrowhead every flat arrow uses. */
export function ArrowDefs({ id }: { id: string }) {
  return (
    <defs>
      <marker id={id} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M1,1.5 L9,5 L1,8.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></marker>
    </defs>
  )
}

/** A fixed arrow between two cards, with an optional label. `labelAt` overrides where the label sits. */
export function FlowArrow({ pts, markerId, dir = 'to', dash, gone, label, labelAt, rotate, className = '', style }: {
  pts: Pt[]; markerId: string; dir?: 'to' | 'both' | 'none'; dash?: boolean; gone?: boolean; label?: string; labelAt?: Pt; rotate?: boolean; className?: string; style?: CSSProperties
}) {
  const mid = labelAt ?? (pts.length === 2 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : { x: (pts[1].x + pts[2].x) / 2, y: (pts[1].y + pts[2].y) / 2 })
  return (
    <g className={`arch-link ${dash ? 'dash' : ''} ${gone ? 'gone' : ''} ${className}`} style={style}>
      <path d={rounded(pts)} markerEnd={dir !== 'none' ? `url(#${markerId})` : undefined} markerStart={dir === 'both' ? `url(#${markerId})` : undefined} />
      {label && (rotate
        ? <text transform={`translate(${mid.x} ${mid.y}) rotate(-90)`} textAnchor="middle">{label}</text>
        : <text x={mid.x} y={mid.y - 6} textAnchor="middle">{label}</text>)}
    </g>
  )
}

/** The note at the bottom of a card (StateIndicator): what this step does to the component, as a coloured pill. */
export function StateIndicator({ pill, box, top, base }: { pill: Pill; box: { w: number }; top: number; base: number }) {
  const icon = pill.icon ?? TONE_ICON[pill.tone ?? '']
  const room = Math.floor((box.w - 26 - (icon ? 16 : 0)) / 6.3)
  const text = pill.text.length > room ? pill.text.slice(0, Math.max(1, room - 1)) + '…' : pill.text
  return (
    <g className={`arch-note tone-${pill.tone ?? 'grey'}`} transform={`translate(0 ${top + base + (STRIP - 4) / 2 - 1})`}>
      <rect x={-box.w / 2 + 6} y={-(STRIP - 4) / 2} width={box.w - 12} height={STRIP - 4} rx={(STRIP - 4) / 2} />
      {icon && <Icon name={icon} size={11} x={-box.w / 2 + 20} y={0} />}
      <text x={icon ? 7 : 0} y={4} textAnchor="middle">{text}</text>
    </g>
  )
}

export interface CardProps {
  id: string; box: Box; label: string; icon: string; tone: string; status: string; pill?: Pill | null
  /** The card keeps a note strip even on steps with no note, so its size never changes. */
  hasNote: boolean; busy?: boolean; gone?: boolean
  /** A narrow version for tight columns: icon above a short title, no subtitle and no note strip. */
  compact?: boolean
}

/** One component of a diagram: an icon tab, a title, an optional second line and the status note. */
export function Card({ id, box: b, label, icon, tone, status, pill, hasNote, busy, gone, compact }: CardProps) {
  const [title, sub] = label.split('\n')
  const top = -b.h / 2
  const base = b.h - (hasNote && !compact ? STRIP : 0)
  return (
    <g className={`arch-card tone-${tone} as-${status} ${gone ? 'gone' : ''} ${busy ? 'busy' : ''}`} data-node={id} style={{ transform: `translate(${b.cx}px, ${b.cy}px)` }}>
      <rect className="arch-card-bg" x={-b.w / 2} y={top} width={b.w} height={b.h} rx={12} />
      {compact ? (
        <>
          <Icon name={icon} size={18} x={0} y={top + 19} />
          <text className="arch-title" x={0} y={top + 42} textAnchor="middle" style={{ fontSize: 11.5 }}>{title.length * 6.6 > b.w - 6 ? title.slice(0, Math.max(3, Math.floor((b.w - 6) / 6.6) - 1)) + '…' : title}</text>
        </>
      ) : (
        <>
          <rect className="arch-card-tab" x={-b.w / 2 + 7} y={top + 7} width={36} height={base - 14} rx={8} />
          <Icon name={icon} size={19} x={-b.w / 2 + 25} y={top + base / 2} />
          <text className="arch-title" x={-b.w / 2 + 54} y={top + (sub ? 24 : base / 2 + 5)}>{title}</text>
          {sub && <text className="arch-sub" x={-b.w / 2 + 54} y={top + 41}>{sub}</text>}
        </>
      )}
      {status === 'down' && <path className="arch-x" d={`M${b.w / 2 - 22},${top + 8} l10,10 m0,-10 l-10,10`} />}
      {pill && !compact && <StateIndicator pill={pill} box={b} top={top} base={base} />}
    </g>
  )
}

// ------------------------------------------------------------------------------------------------ database tables

export const TBL_HEAD = 56
export const TBL_COLS = 22
export const TBL_ROW = 22

/** Every row set a table card ever shows, so the card keeps one size while the rows come and go. */
function rowSets(n: StageNode, scene: StageScene): TableRow[][] {
  const out: TableRow[][] = [n.table?.rows ?? []]
  for (const s of scene.steps) { const r = s.set?.[n.id]?.rows; if (r) out.push(r) }
  return out
}

/** Size of a table card and the width of each column, from the widest cell each column ever holds. */
export function tableMeasure(n: StageNode, scene: StageScene, note = 0) {
  const cols = n.table?.cols ?? []
  const sets = rowSets(n, scene)
  const widths = cols.map((c, j) => Math.max(c.length * 7.4 + 22, ...sets.flatMap((rs) => rs.map((r) => (r.cells[j]?.length ?? 0) * 7 + 22))))
  const rows = Math.max(1, ...sets.map((rs) => rs.length))
  const [title, sub] = (n.label ?? '').split('\n')
  const head = Math.max(title.length * 8 + 70, (sub?.length ?? 0) * 6.2 + 70, note ? note * 6.3 + 48 : 0)
  const w = n.w ?? Math.max(214, head, widths.reduce((a, b) => a + b, 0) + 28)
  return { w, h: TBL_HEAD + TBL_COLS + rows * TBL_ROW + 12 + (note ? STRIP : 0), cols: widths, rows }
}

export interface TableCardProps {
  id: string; box: Box; label: string; icon?: string; tone: string; status: string; pill?: Pill | null; hasNote: boolean; busy?: boolean; gone?: boolean
  cols: string[]; widths: number[]; rows: TableRow[]; sort?: NodePatch['sort']
}

/** A database table as a card: a title, the column headers and one line per row. Rows that are inserted, changed, deleted or read are marked as such. */
export function TableCard({ id, box: b, label, icon, tone, status, pill, hasNote, busy, gone, cols, widths, rows, sort }: TableCardProps) {
  const [title, sub] = label.split('\n')
  const top = -b.h / 2, base = b.h - (hasNote ? STRIP : 0)
  const inner = b.w - 28, sum = widths.reduce((a, c) => a + c, 0) || 1
  const k = inner / sum
  const xs: number[] = []
  let acc = -b.w / 2 + 14
  for (const w of widths) { xs.push(acc); acc += w * k }
  const y0 = top + TBL_HEAD + TBL_COLS
  return (
    <g className={`arch-card arch-table tone-${tone} as-${status} ${gone ? 'gone' : ''} ${busy ? 'busy' : ''}`} data-node={id} style={{ transform: `translate(${b.cx}px, ${b.cy}px)` }}>
      <rect className="arch-card-bg" x={-b.w / 2} y={top} width={b.w} height={b.h} rx={12} />
      <rect className="arch-card-tab" x={-b.w / 2 + 7} y={top + 7} width={36} height={TBL_HEAD - 14} rx={8} />
      <Icon name={icon ?? 'grid'} size={19} x={-b.w / 2 + 25} y={top + TBL_HEAD / 2} />
      <text className="arch-title" x={-b.w / 2 + 54} y={top + (sub ? 24 : TBL_HEAD / 2 + 5)}>{title}</text>
      {sub && <text className="arch-sub" x={-b.w / 2 + 54} y={top + 41}>{sub}</text>}
      {status === 'down' && <path className="arch-x" d={`M${b.w / 2 - 22},${top + 8} l10,10 m0,-10 l-10,10`} />}
      <rect className="tbl-head" x={-b.w / 2 + 8} y={top + TBL_HEAD} width={b.w - 16} height={TBL_COLS - 2} rx={5} />
      {cols.map((c, j) => (
        <text key={c} className="tbl-col" x={xs[j] + 4} y={top + TBL_HEAD + 14}>{c}{sort?.col === j ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</text>
      ))}
      <g className="tbl-rows">
        {rows.map((r, n) => (
          <g key={r.id} className={`tbl-row op-${r.op ?? 'none'}`} style={{ transform: `translate(0px, ${y0 + n * TBL_ROW}px)` }}>
            <rect className="tbl-row-bg" x={-b.w / 2 + 8} y={0} width={b.w - 16} height={TBL_ROW - 2} rx={5} />
            {r.cells.map((c, j) => (
              <g key={j}>
                {r.hot?.includes(j) && <rect className="tbl-hot" x={xs[j] - 1} y={2} width={Math.max(12, widths[j] * k - 6)} height={TBL_ROW - 6} rx={4} />}
                <text x={xs[j] + 4} y={14}>{c}</text>
              </g>
            ))}
          </g>
        ))}
      </g>
      {pill && <StateIndicator pill={pill} box={b} top={top} base={base} />}
    </g>
  )
}

// ------------------------------------------------------------------------------------------------ classes

export const CLS_HEAD = 56
export const CLS_ROW = 22
const CLS_GAP = 10

/** Every member list a class card ever shows, so the card keeps one size while members come and go. */
function memberSets(n: StageNode, scene: StageScene): ClassMember[][] {
  const out: ClassMember[][] = [n.cls?.members ?? []]
  for (const s of scene.steps) { const m = s.set?.[n.id]?.members; if (m) out.push(m) }
  return out
}

/** Size of a class card: wide enough for the longest line it ever shows, tall enough for the most fields and the most methods it ever has. */
export function classMeasure(n: StageNode, scene: StageScene, note = 0) {
  const sets = memberSets(n, scene)
  const longest = Math.max(0, ...sets.flatMap((ms) => ms.map((m) => m.text.length * 7.1 + 28)))
  const fields = Math.max(0, ...sets.map((ms) => ms.filter((m) => m.sec === 'field').length))
  const methods = Math.max(1, ...sets.map((ms) => ms.filter((m) => m.sec === 'method').length))
  const [title, sub] = (n.label ?? '').split('\n')
  const head = Math.max(title.length * 8 + 70, (sub?.length ?? 0) * 6.2 + 70, note ? note * 6.3 + 48 : 0)
  const w = n.w ?? Math.max(214, head, longest)
  return { w, h: CLS_HEAD + (fields ? fields * CLS_ROW + CLS_GAP : 0) + CLS_GAP + methods * CLS_ROW + 8 + (note ? STRIP : 0), fields, methods }
}

export interface ClassCardProps {
  id: string; box: Box; label: string; icon?: string; tone: string; status: string; pill?: Pill | null; hasNote: boolean; busy?: boolean; gone?: boolean
  members: ClassMember[]; fields: number
}

/** A class as a card (the usual box diagram): name on top, fields, a line, methods. A line that is added, changed, removed or being read is marked like a table row. */
export function ClassCard({ id, box: b, label, icon, tone, status, pill, hasNote, busy, gone, members, fields }: ClassCardProps) {
  const [title, sub] = label.split('\n')
  const top = -b.h / 2, base = b.h - (hasNote ? STRIP : 0)
  const yF = top + CLS_HEAD + (fields ? CLS_GAP / 2 : 0)
  const yLine = top + CLS_HEAD + (fields ? fields * CLS_ROW + CLS_GAP : 0)
  const yM = yLine + CLS_GAP / 2
  const place = (m: ClassMember) => members.filter((x) => x.sec === m.sec).indexOf(m)
  return (
    <g className={`arch-card arch-class tone-${tone} as-${status} ${gone ? 'gone' : ''} ${busy ? 'busy' : ''}`} data-node={id} style={{ transform: `translate(${b.cx}px, ${b.cy}px)` }}>
      <rect className="arch-card-bg" x={-b.w / 2} y={top} width={b.w} height={b.h} rx={12} />
      <rect className="arch-card-tab" x={-b.w / 2 + 7} y={top + 7} width={36} height={CLS_HEAD - 14} rx={8} />
      <Icon name={icon ?? 'box'} size={19} x={-b.w / 2 + 25} y={top + CLS_HEAD / 2} />
      <text className="arch-title" x={-b.w / 2 + 54} y={top + (sub ? 24 : CLS_HEAD / 2 + 5)}>{title}</text>
      {sub && <text className="arch-sub" x={-b.w / 2 + 54} y={top + 41}>{sub}</text>}
      {status === 'down' && <path className="arch-x" d={`M${b.w / 2 - 22},${top + 8} l10,10 m0,-10 l-10,10`} />}
      <path className="cls-line" d={`M${-b.w / 2 + 8} ${yLine} H${b.w / 2 - 8}`} />
      <g className="tbl-rows cls-rows">
        {members.map((m) => (
          <g key={m.id} className={`tbl-row cls-row op-${m.op ?? 'none'} sec-${m.sec}`} style={{ transform: `translate(0px, ${(m.sec === 'field' ? yF : yM) + place(m) * CLS_ROW}px)` }}>
            <rect className="tbl-row-bg" x={-b.w / 2 + 8} y={0} width={b.w - 16} height={CLS_ROW - 2} rx={5} />
            <text x={-b.w / 2 + 16} y={14}>{m.text}</text>
          </g>
        ))}
      </g>
      {pill && <StateIndicator pill={pill} box={b} top={top} base={base} />}
    </g>
  )
}

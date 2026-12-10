import type { StageScene } from '../../types'
import { foldState, visibleAt } from './geometry'

/** One line of the "What to look at" panel. `nodes` are the diagram parts it talks about, so hovering the line can light them. */
export interface LookItem { text: string; nodes: string[] }

const MAX = 5
const clip = (t: string, n = 26) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
const list = (xs: string[], n = 4) => (xs.length <= n ? xs.join(', ') : `${xs.slice(0, n).join(', ')} and ${xs.length - n} more`)

/**
 * What to look at on step `i`, worked out from the step itself: the traffic that moves, what appears, leaves or changes,
 * and the operation being run. Nothing here is typed in per lesson, so it cannot go stale when the step changes.
 * A step may instead carry its own `look` lines (authored for that exact step), which win.
 */
export function lookAt(scene: StageScene, i: number): LookItem[] {
  const step = scene.steps[Math.min(i, scene.steps.length - 1)]
  if (step.look?.length) return step.look.slice(0, MAX).map((text) => ({ text, nodes: [] }))

  const now = foldState(scene, i).patch
  const before = i > 0 ? foldState(scene, i - 1).patch : {}
  const byId = new Map(scene.nodes.map((n) => [n.id, n]))
  const nameOf = (id: string, p = now) => ((p[id]?.label ?? byId.get(id)?.label ?? '').split('\n')[0] || '').trim()
  const showable = (id: string) => { const n = byId.get(id); return !!n && n.kind !== 'zone' && n.kind !== 'ring' && !!nameOf(id) }
  const out: LookItem[] = []

  if (step.op) {
    const o = scene.ops?.find((x) => x.id === step.op)
    if (o) out.push({ text: `Operation: ${o.label}`, nodes: [] })
  }

  // traffic: one line per distinct route
  const seen = new Set<string>()
  const routes: LookItem[] = []
  for (const f of step.flows ?? []) {
    const names = f.path.map((id) => nameOf(id)).filter(Boolean)
    if (names.length < 2) continue
    const kind = f.label ?? scene.legend.find((l) => l.kind === f.kind)?.label ?? f.kind
    const key = `${kind}|${names.join('>')}`
    if (seen.has(key)) continue
    seen.add(key)
    routes.push({ text: `${kind}: ${names.join(' → ')}`, nodes: f.path })
  }
  out.push(...routes.slice(0, 3))
  if (routes.length > 3) out.push({ text: `${routes.length - 3} more routes on the diagram`, nodes: [] })

  if (i === 0) {
    const ids = scene.nodes.filter((n) => visibleAt(n, now[n.id], 0) && showable(n.id)).map((n) => n.id)
    if (ids.length && !routes.length) out.push({ text: `On screen: ${list(ids.map((id) => nameOf(id)), 5)}`, nodes: ids })
  } else {
    const appear: string[] = [], leave: string[] = [], relabel: { id: string; from: string; to: string }[] = [], pills: { id: string; text: string }[] = [], bad: LookItem[] = []
    for (const n of scene.nodes) {
      if (n.kind === 'zone' || n.kind === 'ring') continue
      const was = visibleAt(n, before[n.id], i - 1), is = visibleAt(n, now[n.id], i)
      if (is && !was && showable(n.id)) appear.push(n.id)
      else if (!is && was && showable(n.id)) leave.push(n.id)
      else if (is && was) {
        const a = nameOf(n.id, before), b = nameOf(n.id)
        if (a && b && a !== b) relabel.push({ id: n.id, from: a, to: b })
        const pt = now[n.id]?.pill?.text
        if (pt && before[n.id]?.pill?.text !== pt) pills.push({ id: n.id, text: pt })
        const st = now[n.id]?.status
        if (st && st !== before[n.id]?.status && showable(n.id)) {
          if (st === 'down') bad.push({ text: `${nameOf(n.id)} is down`, nodes: [n.id] })
          else if (st === 'hot') bad.push({ text: `${nameOf(n.id)} is overloaded`, nodes: [n.id] })
        }
      }
    }
    if (appear.length) out.push({ text: `Appears: ${list(appear.map((id) => nameOf(id)))}`, nodes: appear })
    if (leave.length) out.push({ text: `Leaves: ${list(leave.map((id) => nameOf(id)))}`, nodes: leave })
    if (relabel.length && relabel.length <= 2) for (const r of relabel) out.push({ text: `${clip(nameOf(r.id, before) || r.id, 18)} changes: ${clip(r.from)} → ${clip(r.to)}`, nodes: [r.id] })
    else if (relabel.length) out.push({ text: `${relabel.length} values change`, nodes: relabel.map((r) => r.id) })
    for (const p of pills.slice(0, 2)) out.push({ text: `${nameOf(p.id) || 'Note'}: ${clip(p.text, 40)}`, nodes: [p.id] })
    out.push(...bad)
  }

  return out.length ? out.slice(0, MAX) : [{ text: step.short ?? step.title, nodes: [] }]
}

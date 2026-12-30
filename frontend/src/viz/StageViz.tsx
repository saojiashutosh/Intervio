import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'
import { useMotion } from '../theme'
import { Predict } from '../components/Predict'
import { Player, useSpeed } from '../components/Player'
import { ComplexityCard, LookCard } from '../components/StageInsight'
import { lookAt } from './stage/look'
import type { StageScene, StageStep } from '../types'
import { Icon, IconInline } from './stage/icons'
import { NetPanel } from './NetViz'
import { ArchCanvas } from './ArchViz'
import { SeqCanvas } from './SeqViz'
import { ChartCanvas } from './ChartViz'
import { PipelineStrip, StateTrail } from './stage/strips'
import { NodeView, Packet, type Hop, type Press } from './stage/parts'
import { OPS_W, anchor, foldState, iso, radiusOf, sceneBounds, visibleAt } from './stage/geometry'

const TAGS: Record<StageStep['tag'], string> = { problem: 'Problem', technique: 'Technique', solution: 'Solution', insight: 'Key idea', case: 'Case' }
const CALLOUTS = { tip: { t: 'Good to know', i: 'check' }, warn: { t: 'Watch out', i: 'alert' }, insight: { t: 'Key idea', i: 'bolt' } } as const
const SPEED = 170 // px per second along a link


function Floor({ box }: { box: { x: number; y: number; w: number; h: number } }) {
  const lines: ReactElement[] = []
  const span = Math.ceil((box.w + box.h) / 40) + 4
  for (let k = -span; k <= span; k++) {
    const a = iso(k, -span), b = iso(k, span), c = iso(-span, k), d = iso(span, k)
    lines.push(<line key={`a${k}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />, <line key={`b${k}`} x1={c.x} y1={c.y} x2={d.x} y2={d.y} />)
  }
  return <g className="floor">{lines}</g>
}

/** The scenario and step live in the URL hash (#scene=2&step=5, both 1-based) so a step can be linked to and a reload keeps your place. */
function readHash() {
  const h = typeof window === 'undefined' ? '' : window.location.hash
  const sc = /scene=(\d+)/.exec(h), st = /step=(\d+)/.exec(h)
  return { scene: sc ? Math.max(0, +sc[1] - 1) : 0, step: st ? Math.max(0, +st[1] - 1) : 0 }
}
function writeHash(scene: number, step: number) {
  try {
    const h = scene || step ? `#scene=${scene + 1}&step=${step + 1}` : ''
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + h)
  } catch { /* history is unavailable in some embedded views: the step just is not linkable there */ }
}

function Scene({ scene, sceneIndex = 0, startStep = 0 }: { scene: StageScene; sceneIndex?: number; startStep?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [i, setI] = useState(() => Math.max(0, Math.min(startStep, scene.steps.length - 1)))
  const [replay, setReplay] = useState(0)
  const [playing, setPlaying] = useState(false)   // auto-play: step through the whole lesson on a timer
  const [frozen, setFrozen] = useState(false)     // the picture is held still mid-step
  const [speed, setSpeed] = useSpeed()
  const rootRef = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState<Set<number>>(new Set())
  const svgRef = useRef<SVGSVGElement>(null)
  const last = scene.steps.length - 1
  const step = scene.steps[Math.min(i, last)]
  const box = useMemo(() => sceneBounds(scene), [scene])
  const { patch, hud } = useMemo(() => foldState(scene, i), [scene, i])
  const { reduced: still, systemAsks, set: setMotion } = useMotion()
  // Which nodes and which directed roads this step's traffic uses: they light up while the packets run.
  const traffic = useMemo(() => {
    const nodes = new Set<string>(), roads = new Map<string, string>()
    for (const f of step.flows ?? []) {
      f.path.forEach((id) => nodes.add(id))
      for (let k = 1; k < f.path.length; k++) roads.set(`${f.path[k - 1]}>${f.path[k]}`, f.kind)
    }
    return { nodes, roads }
  }, [step])
  const predicted = step.predict && !done.has(i)
  const look = useMemo(() => lookAt(scene, i), [scene, i])
  // hovering a line of 'What to look at' lights the diagram parts it names (a class on the live nodes, so no re-render of the picture)
  const focusNodes = (ids: string[] | null) => {
    const el = rootRef.current
    if (!el) return
    el.classList.toggle('look-on', Boolean(ids))
    el.querySelectorAll('[data-node]').forEach((g) => g.classList.toggle('look-focus', Boolean(ids?.includes((g as HTMLElement).dataset.node ?? ''))))
  }
  const diagram = scene.nodes.length > 0

  const go = (n: number) => { const t = Math.max(0, Math.min(last, n)); setI(t); setFrozen(false); writeHash(sceneIndex, t) }
  /** Manual stepping (buttons, keys, the track) stops auto-play; the timer below moves on with `go` directly. */
  const seek = (n: number) => { setPlaying(false); go(n) }
  const again = () => { setReplay((r) => r + 1); setFrozen(false) }
  const reset = () => { setPlaying(false); setReplay((r) => r + 1); go(0) }
  const toggle = () => {
    if (playing) { setPlaying(false); setFrozen(true); return }
    setFrozen(false); setPlaying(true)
    if (i >= last) go(0)
  }

  // SVG animation clocks run from page load; rewind so each step's packets start from the beginning.
  useLayoutEffect(() => { svgRef.current?.setCurrentTime?.(0); svgRef.current?.unpauseAnimations?.() }, [i, replay, speed])
  useEffect(() => { const s = svgRef.current; if (!s) return; if (frozen) s.pauseAnimations?.(); else s.unpauseAnimations?.() }, [frozen])
  // CSS animations (blocks dropping, pulses, camera-free motion) follow the same speed and the same pause as the packets.
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el || typeof el.getAnimations !== 'function') return
    for (const a of el.getAnimations({ subtree: true })) {
      a.updatePlaybackRate(speed)
      if (frozen) a.pause(); else if (a.playState === 'paused') a.play()
    }
  }, [i, replay, speed, frozen, scene])
  // Auto-play: read time grows with the step's text; a question holds the lesson until it is answered or skipped.
  useEffect(() => {
    if (!playing || predicted) return
    if (i >= last) { setPlaying(false); return }
    const chars = step.body.join(' ').length + step.title.length
    const dwell = Math.min(11000, 3200 + chars * 22) / speed
    const t = window.setTimeout(() => go(i + 1), dwell)
    return () => window.clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, i, speed, predicted])

  const pos = (id: string) => {
    const n = scene.nodes.find((x) => x.id === id)
    if (!n) return null
    const p = patch[id]
    return { n, x: p?.x ?? n.x, y: p?.y ?? n.y, z: p?.z ?? n.z ?? 0 }
  }
  // What this step does to each node. A node that appears glides in, one after another (lower ones first); a node that leaves
  // glides out, top ones first; a node whose label, colour, note or status changes pulses. Everything else stays still.
  const appearedAt = useRef<Record<string, number>>({})
  const motion = useMemo(() => {
    const appear = new Map<string, number>(), leave = new Map<string, number>(), pulse = new Set<string>(), hops = new Map<string, Hop>(), press = new Map<string, Press>()
    if (i === 0) return { appear, leave, pulse, hops, press }
    const before = foldState(scene, i - 1).patch
    const ins: { id: string; y: number; sx: number }[] = [], outs: { id: string; y: number; sx: number; dir: number }[] = []
    for (const n of scene.nodes) {
      const a = before[n.id], b = patch[n.id]
      const was = visibleAt(n, a, i - 1), now = visibleAt(n, b, i)
      const px = b?.x ?? n.x, py = b?.y ?? n.y
      const sy = px + py, sx = px - py              // depth (up and down the screen) and across
      if (now && !was) ins.push({ id: n.id, y: sy, sx })
      else if (!now && was) outs.push({ id: n.id, y: sy, sx, dir: Math.sign((n.exit ?? [0, 0])[0]) })
      else if (now && ((a?.label ?? n.label) !== (b?.label ?? n.label) || (b?.pill?.text && a?.pill?.text !== b?.pill?.text))) pulse.add(n.id)
      // A node marked `arc` that moves a long way flies there in an arc (a short nudge, such as a peek or a slide forward in a queue, just glides).
      if (now && was && n.arc) {
        const p0 = iso(a?.x ?? n.x, a?.y ?? n.y, a?.z ?? n.z ?? 0), p1 = iso(px, py, b?.z ?? n.z ?? 0)
        const dx = p1.x - p0.x, dy = p1.y - p0.y, dist = Math.hypot(dx, dy)
        if (dist > 100) hops.set(n.id, { dx, dy, lift: Math.round(Math.min(90, 36 + dist * 0.12)), dur: Math.round(Math.min(1.05, 0.62 + dist / 1100) * 100) / 100, key: i })
        else {
          // A block whose value changed to a value that another block held a moment ago takes that value's place: it flies in from that block's slot.
          // Two blocks that trade values cross over (a swap); a row that shifts slides along; a copy flies from the block that keeps its value.
          const prevLabel = a?.label ?? n.label, newLabel = b?.label ?? n.label
          if (newLabel && prevLabel !== newLabel) {
            let best: { x: number; y: number; d: number } | null = null
            for (const m of scene.nodes) {
              if (m.id === n.id || !m.arc) continue
              const am = before[m.id]
              if (!visibleAt(m, am, i - 1) || (am?.label ?? m.label) !== newLabel) continue
              const q = iso(am?.x ?? m.x, am?.y ?? m.y, am?.z ?? m.z ?? 0), d = Math.hypot(q.x - p1.x, q.y - p1.y)
              if (!best || d < best.d) best = { x: q.x, y: q.y, d }
            }
            if (best && best.d > 40) hops.set(n.id, { dx: p1.x - best.x, dy: p1.y - best.y, lift: Math.round(Math.min(70, 22 + best.d * 0.2)), dur: Math.round(Math.min(0.95, 0.5 + best.d / 900) * 100) / 100, key: i })
          }
        }
      }
    }
    for (const id of hops.keys()) pulse.delete(id)    // a block that flies does not also pulse
    // When a block lands on a pile, the blocks under it are pressed down a little, one after another, each by less than the one above.
    for (const [id, h] of hops) {
      const hn = scene.nodes.find((x) => x.id === id)!, hp = patch[id]
      const hx = hp?.x ?? hn.x, hy = hp?.y ?? hn.y, hz = hp?.z ?? hn.z ?? 0
      scene.nodes
        .filter((m) => m.kind === 'cube' && m.id !== id && !hops.has(m.id) && visibleAt(m, patch[m.id], i))
        .map((m) => ({ id: m.id, x: patch[m.id]?.x ?? m.x, y: patch[m.id]?.y ?? m.y, z: patch[m.id]?.z ?? m.z ?? 0 }))
        .filter((o) => Math.abs(o.x - hx) < 0.05 && Math.abs(o.y - hy) < 0.05 && o.z < hz - 1)
        .sort((u, v) => v.z - u.z)
        .forEach((o, k) => { if (!press.has(o.id)) press.set(o.id, { amp: 0.055 * 0.7 ** k, delay: Math.max(0, h.dur - 0.08 + k * 0.045), key: i }) })
    }
    // up and down a column: the lower ones come first and the top ones leave first; along a row: the ones nearest the exit leave first
    // (arrivals wait for the departures, and for any block that is still in flight)
    const wait = outs.length + (hops.size ? 2 : 0)
    ins.sort((p, q) => q.y - p.y || p.sx - q.sx).forEach((e, k) => appear.set(e.id, k + wait))
    outs.sort((p, q) => p.y - q.y || (q.sx - p.sx) * (p.dir || 1)).forEach((e, k) => leave.set(e.id, k))
    return { appear, leave, pulse, hops, press }
  }, [scene, patch, i])
  const live = scene.nodes.filter((n) => visibleAt(n, patch[n.id], i))
  const ordered = [...scene.nodes].sort((a, b) => {
    const rank = (n: typeof a) => (n.kind === 'zone' ? 0 : n.kind === 'ring' ? 1 : 2)
    const pa = pos(a.id)!, pb = pos(b.id)!
    return rank(a) - rank(b) || (pa.x + pa.y) - (pb.x + pb.y) || pa.z - pb.z
  })

  const linkEnds = (a: string, b: string, trimA = true, trimB = true) => {
    const A = pos(a), B = pos(b)
    if (!A || !B) return null
    const p = anchor(A.n, A.x, A.y, A.z), q = anchor(B.n, B.x, B.y, B.z)
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1
    const ux = (q.x - p.x) / len, uy = (q.y - p.y) / len
    const ra = trimA ? radiusOf(A.n) : 0, rb = trimB ? radiusOf(B.n) : 0
    return { p: { x: p.x + ux * ra, y: p.y + uy * ra }, q: { x: q.x - ux * rb, y: q.y - uy * rb } }
  }

  /** Points a packet visits: start just outside the first node, pass through the middle ones, stop just outside the last. */
  const pathPoints = (ids: string[]) => {
    const es = ids.flatMap((id) => { const A = pos(id); return A ? [{ c: anchor(A.n, A.x, A.y, A.z), r: radiusOf(A.n) }] : [] })
    const toward = (from: { x: number; y: number }, to: { x: number; y: number }, r: number) => {
      const len = Math.hypot(to.x - from.x, to.y - from.y) || 1
      return { x: from.x + ((to.x - from.x) / len) * r, y: from.y + ((to.y - from.y) / len) * r }
    }
    return es.map((e, k) => (es.length < 2 ? e.c : k === 0 ? toward(e.c, es[1].c, e.r) : k === es.length - 1 ? toward(e.c, es[k - 1].c, e.r) : e.c))
  }

  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement
    if (e.key === 'ArrowRight') { e.preventDefault(); seek(i + 1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); seek(i - 1) }
    else if (e.key === 'r' || e.key === 'R') again()
    else if (e.key === ' ' && t.tagName !== 'BUTTON' && t.tagName !== 'SELECT') { e.preventDefault(); toggle() }
  }

  const changeBadge = (c: string) => (/^[+\-~] /.test(c) ? [c[0], c.slice(2)] : ['~', c])
  const bodyHidden = Boolean(predicted)

  return (
    <div ref={rootRef} className={`stage ${diagram ? '' : 'no-diagram'}`} tabIndex={0} onKeyDown={onKey} role="group" aria-label={`${scene.title}. Click the diagram, then use the left and right arrow keys to step.`}>
      <div className="stage-top">
        <Player step={i} count={scene.steps.length} titles={scene.steps.map((x) => x.short ?? x.title)} playing={playing} speed={speed} target={rootRef}
          onSeek={seek} onToggle={toggle} onReset={reset} onSpeed={setSpeed} />
      </div>
      <div className="stage-hud" aria-live="polite">
        {hud.map((h) => (
          <div key={h.k} className={`hud ${h.tone ?? ''}`}>
            <span className="hud-k">{h.k}</span>
            <span key={h.v} className="hud-v">{h.v}</span>
          </div>
        ))}
      </div>

      {diagram && systemAsks && (
        <p className="muted small motion-note" role="status">
          {still ? 'Your system asks for reduced motion, so the diagram is still and the packets do not move. ' : 'Animations are on, although your system asks for reduced motion. '}
          <button className="ghost" onClick={() => setMotion(still)}>{still ? 'Play animations anyway' : 'Back to reduced motion'}</button>
        </p>
      )}

      <div className="stage-cq"><div className={`stage-main ${scene.net || scene.arch || scene.seq || scene.chart ? 'wide' : ''}`}>
      <div className="stage-visual">
      {diagram && scene.net && <NetPanel scene={scene} step={step} i={i} patch={patch} svgRef={svgRef} replay={replay} still={still} rate={speed} go={seek} />}
      {diagram && scene.pipe && <PipelineStrip scene={scene} i={i} patch={patch} />}
      {diagram && !scene.net && <div className={`stage-canvas ${scene.arch || scene.seq || scene.chart ? 'arch' : ''}`}>
        <div className="stage-caption"><span className={`stag ${step.tag}`}>{TAGS[step.tag]}</span><b>{step.short ?? step.title}</b></div>
        {scene.chart ? <ChartCanvas scene={scene} step={step} i={i} patch={patch} svgRef={svgRef} replay={replay} still={still} rate={speed} /> : scene.seq ? <SeqCanvas scene={scene} step={step} i={i} patch={patch} svgRef={svgRef} replay={replay} still={still} rate={speed} /> : scene.arch ? <ArchCanvas scene={scene} step={step} i={i} patch={patch} svgRef={svgRef} replay={replay} still={still} rate={speed} /> : <svg ref={svgRef} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} style={{ aspectRatio: `${box.w} / ${box.h}` }} role="img" aria-label={`${scene.title}, step ${i + 1} of ${scene.steps.length}: ${step.title}`}>
          <defs>
            <marker id={`${uid}-ah`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
              <path d="M0,1 L10,5 L0,9 z" fill="currentColor" />
            </marker>
            <clipPath id={`${uid}-clip`}><rect x={box.x} y={box.y} width={box.w} height={box.h} /></clipPath>
          </defs>
          <g clipPath={`url(#${uid}-clip)`}><Floor box={box} /></g>

          {/* zones and the ring sit on the floor, links and nodes above them */}
          {ordered.filter((n) => n.kind === 'zone' || n.kind === 'ring').map((n) => {
            const p = pos(n.id)!
            return <NodeView key={`${n.id}-${replay}`} node={n} patch={patch[n.id]} shown={visibleAt(n, patch[n.id], i)} x={p.x} y={p.y} />
          })}

          <g className="links" key={`links-${replay}`}>
            {scene.links.map((l, k) => {
              const e = linkEnds(l.a, l.b)
              if (!e) return null
              const A = scene.nodes.find((n) => n.id === l.a)!, B = scene.nodes.find((n) => n.id === l.b)!
              const shown = visibleAt(A, patch[A.id], i) && visibleAt(B, patch[B.id], i) && (l.from === undefined || i >= l.from) && (l.until === undefined || i <= l.until)
              const dir = l.dir ?? 'both'
              const fwd = traffic.roads.get(`${l.a}>${l.b}`), back = traffic.roads.get(`${l.b}>${l.a}`)
              const lit = shown && !still ? (fwd ? { kind: fwd, rev: false } : back ? { kind: back, rev: true } : null) : null
              return (
                <g key={k} style={{ animationDelay: `${0.55 + Math.min(k * 0.05, 0.5)}s` }} className={`link ${l.dash ? 'dash' : ''} ${shown ? '' : 'gone'} ${patch[A.id]?.status === 'down' || patch[B.id]?.status === 'down' ? 'weak' : ''}`}>
                  <line x1={e.p.x} y1={e.p.y} x2={e.q.x} y2={e.q.y} markerEnd={dir !== 'none' ? `url(#${uid}-ah)` : undefined} markerStart={dir === 'both' ? `url(#${uid}-ah)` : undefined} />
                  {lit && <line className={`flow-line pk-${lit.kind}`} x1={lit.rev ? e.q.x : e.p.x} y1={lit.rev ? e.q.y : e.p.y} x2={lit.rev ? e.p.x : e.q.x} y2={lit.rev ? e.p.y : e.q.y} />}
                  {l.label && <text x={(e.p.x + e.q.x) / 2} y={(e.p.y + e.q.y) / 2 - 7} textAnchor="middle">{l.label}</text>}
                </g>
              )
            })}
          </g>

          {ordered.filter((n) => n.kind !== 'zone' && n.kind !== 'ring').map((n, ord) => {
            const p = pos(n.id)!
            const ap = motion.appear.get(n.id)
            if (ap !== undefined) appearedAt.current[n.id] = i
            return <NodeView order={ap !== undefined ? 0 : ord} appearIdx={ap} leaveIdx={motion.leave.get(n.id)} hop={motion.hops.get(n.id)} press={motion.press.get(n.id)} pulseKey={motion.pulse.has(n.id) ? i : undefined} key={`${n.id}-${replay}-${appearedAt.current[n.id] ?? 'first'}`} node={n} patch={patch[n.id]} shown={visibleAt(n, patch[n.id], i)} x={p.x} y={p.y} z={p.z} active={traffic.nodes.has(n.id)} />
          })}

          {scene.ops && (
            <g className="ops" transform={`translate(${box.x + 10} ${box.y + 56})`} aria-hidden>
              <rect className="ops-frame" width={OPS_W - 22} height={32 + scene.ops.length * 34} rx={11} />
              <text className="ops-title" x={14} y={20}>OPERATIONS</text>
              {scene.ops.map((o, k) => (
                <g key={o.id} className={`ops-row ${step.op === o.id ? 'is-active' : ''}`} transform={`translate(8 ${34 + k * 34})`}>
                  <rect width={OPS_W - 38} height={28} rx={7} />
                  {o.icon && <Icon name={o.icon} size={14} x={15} y={14} />}
                  <text x={32} y={18.5}>{o.label}</text>
                </g>
              ))}
            </g>
          )}

          <g className="packets" key={`${i}-${replay}-${speed}`}>
            {(step.flows ?? []).flatMap((f, fi) => {
              const pts = pathPoints(f.path)
              let length = 0
              for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y)
              const move = Math.max(0.9, length / SPEED) / speed
              const n = f.n ?? 2
              return Array.from({ length: n }, (_, k) => (
                <Packet key={`${fi}-${k}`} pts={pts} kind={f.kind} begin={((f.delay ?? 0) + k * 0.55 + fi * 0.15) / speed} move={move} gap={Math.max(0.6 / speed, (n * 0.55 + 0.9) / speed - move)} still={still} />
              ))
            })}
          </g>
        </svg>}

        <ul className="sr-only" aria-label="What the diagram shows at this step">
          {live.map((n) => <li key={n.id}>{[patch[n.id]?.label ?? n.label ?? n.id, patch[n.id]?.status && patch[n.id]!.status !== 'ok' ? patch[n.id]!.status : '', patch[n.id]?.pill?.text ?? '', (patch[n.id]?.rows ?? n.table?.rows ?? []).map((r) => r.cells.join(' ') + (r.op ? ` (${r.op})` : '')).concat((patch[n.id]?.members ?? n.cls?.members ?? []).map((m) => m.text + (m.op ? ` (${m.op})` : ''))).join('; ')].filter(Boolean).join(': ')}</li>)}
        </ul>
      </div>}

      {diagram && scene.state && <StateTrail scene={scene} i={i} />}
      {diagram && !scene.arch && !scene.seq && !scene.chart && <p className="swipe-hint">Swipe the diagram sideways to see all of it. The text below describes every step.</p>}
      {diagram && !scene.net && (
        <ul className="stage-legend" aria-label="Legend">
          {scene.legend.map((l) => <li key={l.kind}><span className={`swatch pk-${l.kind}`} />{l.label}</li>)}
        </ul>
      )}
      </div>
      {diagram && (
        <aside className="stage-insight" aria-label="About this step">
          <LookCard items={look} step={i} locked={Boolean(predicted)} onFocus={focusNodes} />
          {scene.complexity && !predicted && <ComplexityCard complexity={scene.complexity} />}
        </aside>
      )}
      </div></div>

      <nav className="stage-rail" aria-label="Steps in this lesson">
        <p className="rail-h">In this lesson <span>Step {i + 1} of {scene.steps.length}</span></p>
        <ol>
          {scene.steps.map((s, k) => (
            <li key={k}>
              <button className={`${k === i ? 'cur' : ''} ${k < i ? 'past' : ''}`} onClick={() => seek(k)} aria-current={k === i ? 'step' : undefined} title={s.title}>
                <span className="dotn">{k < i ? '✓' : k + 1}</span>
                <span className="rname">{s.short ?? s.title}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="stage-panel">
        <div className="stage-text" key={i}>
          <p className="stage-step"><span className={`stag ${step.tag}`}>{TAGS[step.tag]}</span> Step {i + 1} / {scene.steps.length}</p>
          <h4>{step.title}</h4>
          {step.predict && (
            <div>
              <Predict key={`p-${scene.id}-${i}`} {...step.predict} onAnswer={() => setDone((d) => new Set(d).add(i))} />
              {!done.has(i) && <button className="linkish" onClick={() => setDone((d) => new Set(d).add(i))}>Skip, just show me</button>}
            </div>
          )}
          {!bodyHidden && (
            <>
              {step.body.map((p, k) => <p key={k}>{p}</p>)}
              {[...(step.card ? [step.card] : []), ...(step.cards ?? [])].map((cd, ci) => (
                <div className="stage-card" key={`${i}-card-${ci}`}>
                  <h5>{cd.title}</h5>
                  {cd.lines.map((l, k) => <p key={k} className={cd.hl?.includes(k) ? 'hl' : ''}>{l}</p>)}
                </div>
              ))}
              {step.callout && (
                <div className={`scallout ${step.callout.kind}`}>
                  <IconInline name={CALLOUTS[step.callout.kind].i} size={16} />
                  <div><b>{CALLOUTS[step.callout.kind].t}</b><p>{step.callout.text}</p></div>
                </div>
              )}
            </>
          )}
        </div>
        <aside className="stage-side">
          {step.changes && step.changes.length > 0 && !bodyHidden && (
            <div>
              <h5>What changed</h5>
              <ul className="changes">{step.changes.map((c, k) => { const [s, t] = changeBadge(c); return <li key={k}><span className={`sg ${s === '+' ? 'add' : s === '-' ? 'del' : 'mod'}`}>{s}</span>{t}</li> })}</ul>
            </div>
          )}
          <div>
            <h5>You will learn</h5>
            <ul className="learn">{scene.learn.map((l) => <li key={l.text} className={i >= l.at ? 'ok' : ''}><span aria-hidden>{i >= l.at ? '✓' : '○'}</span>{l.text}</li>)}</ul>
          </div>
        </aside>
      </div>

      <div className="stage-nav">
        <button className="ghost" onClick={() => seek(i - 1)} disabled={i === 0}>← Back</button>
        <span className="muted small hint">{diagram ? 'Click the diagram, then ← → step · R replay · Space play or pause' : 'Use ← → to step when this panel is focused'}</span>
        <button className="primary" onClick={() => seek(i + 1)} disabled={i === last}>{i === last ? 'End of lesson' : `Next: ${scene.steps[i + 1].short ?? scene.steps[i + 1].title} →`}</button>
      </div>
    </div>
  )
}

/** Renders a concept's `stage` scenes: an isometric diagram that changes as you step through the lesson. */
export default function StageViz({ scenes }: { scenes: StageScene[] }) {
  const start = useRef(readHash())
  const [idx, setIdx] = useState(() => Math.max(0, Math.min(start.current.scene, scenes.length - 1)))
  if (!scenes.length) return <p className="muted">No animation yet.</p>
  const s = scenes[Math.min(idx, scenes.length - 1)]
  return (
    <div>
      {scenes.length > 1 && (
        <div className="seg" role="group" aria-label="Scenario">
          {scenes.map((x, k) => <button key={x.id} className={k === idx ? 'on' : ''} onClick={() => { setIdx(k); writeHash(k, 0) }}>{x.title}</button>)}
        </div>
      )}
      <Scene key={s.id} scene={s} sceneIndex={Math.min(idx, scenes.length - 1)} startStep={Math.min(idx, scenes.length - 1) === start.current.scene ? start.current.step : 0} />
    </div>
  )
}


import { Fragment, useMemo } from 'react'
import type { NodePatch, StageScene } from '../../types'
import { foldState, visibleAt } from './geometry'
import { IconInline } from './icons'

/**
 * Two small strips that sit under (or above) an architecture-style picture and say in words what the picture shows.
 * They read the same step data as the picture, so they move with the player and cost no extra state.
 */
const titleOf = (scene: StageScene, id: string, p?: NodePatch) => (p?.label ?? scene.nodes.find((n) => n.id === id)?.label ?? id).split('\n')[0]

/** The states the machine has been in, in order, with the current one marked, and a red chip when this step tries something the state does not allow. */
export function StateTrail({ scene, i }: { scene: StageScene; i: number }) {
  const states = scene.state?.states ?? []
  const { trail, now, blocked } = useMemo(() => {
    const trail: { id: string; label: string }[] = []
    let now: string | undefined
    for (let k = 0; k <= i; k++) {
      const patch = foldState(scene, k).patch
      const live = states.find((id) => patch[id]?.status === 'live' && scene.nodes.some((n) => n.id === id && visibleAt(n, patch[id], k)))
      if (live && live !== trail[trail.length - 1]?.id) trail.push({ id: live, label: titleOf(scene, live, patch[live]) })
      if (k === i) now = live
    }
    // a failed packet that starts at a state means that state refused what it was asked
    const patch = foldState(scene, i).patch
    const bad = (scene.steps[i].flows ?? []).find((f) => f.kind === 'fail' && (states.includes(f.path[0]) || states.includes(f.path[f.path.length - 1])))
    const sid = bad ? (states.includes(bad.path[0]) ? bad.path[0] : bad.path[bad.path.length - 1]) : undefined
    return { trail, now, blocked: sid ? { id: sid, text: patch[sid]?.pill?.text ?? 'not allowed here' } : undefined }
  }, [scene, i, states])
  return (
    <div className="trail" aria-label="States visited so far">
      <span className="trail-h">State history</span>
      <ol>
        {trail.map((t, k) => (
          <Fragment key={k}>
            {k > 0 && <li className="trail-arrow" aria-hidden>→</li>}
            <li className={`chip ${t.id === now && k === trail.length - 1 ? 'cur' : ''}`} aria-current={t.id === now && k === trail.length - 1 ? 'step' : undefined}>{t.label}</li>
          </Fragment>
        ))}
        {blocked && <li className="chip bad"><IconInline name="x" size={12} />{blocked.text}</li>}
      </ol>
    </div>
  )
}

export type StageState = 'done' | 'running' | 'retry' | 'failed' | 'skipped' | 'waiting'
const STATE_LABEL: Record<StageState, string> = { done: 'done', running: 'running', retry: 'retrying', failed: 'failed', skipped: 'skipped', waiting: 'waiting' }
const STATE_ICON: Record<StageState, string> = { done: 'check', running: 'bolt', retry: 'repeat', failed: 'x', skipped: 'minus', waiting: 'clock' }

/** How one stage of a pipeline is doing, read from its card on this step. */
export function stageState(p?: NodePatch): StageState {
  if (p?.status === 'down' || p?.status === 'hot') return 'failed'
  if (p?.status === 'dim') return 'skipped'
  if (p?.pill?.icon === 'repeat') return 'retry'
  if (p?.status === 'live') return 'running'
  if (p?.pill?.tone === 'green' || p?.pill?.icon === 'check') return 'done'
  return 'waiting'
}

/** The stages of a pipeline in order, each as done, running, retrying, failed or skipped. */
export function PipelineStrip({ scene, i, patch }: { scene: StageScene; i: number; patch: Record<string, NodePatch> }) {
  const ids = (scene.pipe?.stages ?? []).filter((id) => scene.nodes.some((n) => n.id === id && visibleAt(n, patch[id], i)))
  return (
    <ol className="pipe" aria-label="Pipeline stages">
      {ids.map((id, k) => {
        const st = stageState(patch[id]), note = patch[id]?.pill?.text
        return (
          <Fragment key={id}>
            {k > 0 && <li className="trail-arrow" aria-hidden>›</li>}
            <li className={`chip st-${st}`} data-stage={id}>
              <IconInline name={STATE_ICON[st]} size={12} />
              <b>{titleOf(scene, id, patch[id])}</b>
              <span>{note ?? STATE_LABEL[st]}</span>
            </li>
          </Fragment>
        )
      })}
    </ol>
  )
}

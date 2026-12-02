import { lazy, Suspense } from 'react'
import { Skeleton } from '../../components/Skeleton'

/** Small visuals embedded inside the reading text with an `@viz:<id>` line. */
const registry = {
  'er-anatomy': lazy(() => import('./ErVisuals').then((m) => ({ default: m.ErAnatomy }))),
  'er-notation': lazy(() => import('./ErVisuals').then((m) => ({ default: m.ErNotation }))),
  'er-design': lazy(() => import('./ErVisuals').then((m) => ({ default: m.ErDesign }))),
  'fk-side': lazy(() => import('./ErVisuals').then((m) => ({ default: m.FkSide }))),
  joins: lazy(() => import('./DataVisuals').then((m) => ({ default: m.JoinsViz }))),
  decompose: lazy(() => import('./DataVisuals').then((m) => ({ default: m.DecomposeViz }))),
  'composite-index': lazy(() => import('./DataVisuals').then((m) => ({ default: m.CompositeIndexViz }))),
  mvcc: lazy(() => import('./SystemVisuals').then((m) => ({ default: m.MvccViz }))),
  deadlock: lazy(() => import('./SystemVisuals').then((m) => ({ default: m.DeadlockViz }))),
  hashring: lazy(() => import('./SystemVisuals').then((m) => ({ default: m.HashRingViz }))),
  'celery-flow': lazy(() => import('./SystemVisuals').then((m) => ({ default: m.CeleryFlowViz }))),
  wal: lazy(() => import('./SystemVisuals').then((m) => ({ default: m.WalViz }))),
  'sd-framework': lazy(() => import('./OpsVisuals').then((m) => ({ default: m.SdFramework }))),
  pool: lazy(() => import('./OpsVisuals').then((m) => ({ default: m.PoolViz }))),
  'cache-aside': lazy(() => import('./SystemVisuals').then((m) => ({ default: m.CacheAsideViz }))),
  'loss-curve': lazy(() => import('./MlVisuals').then((m) => ({ default: m.LossCurveViz }))),
}

export type InlineId = keyof typeof registry

export const INLINE_TITLES: Record<InlineId, string> = {
  'er-anatomy': 'What each part of an ER drawing becomes',
  'er-notation': "Read crow's-foot notation",
  'er-design': 'Design a schema step by step',
  'fk-side': 'Where does the foreign key go?',
  joins: 'See which rows each JOIN keeps',
  decompose: 'Normalize a flat table, step by step',
  'composite-index': 'The leftmost-prefix rule',
  mvcc: 'MVCC: how readers and writers avoid each other',
  deadlock: 'How a deadlock forms, and how ordering prevents it',
  hashring: 'Consistent hashing: add a server',
  'celery-flow': 'What happens to a Celery task',
  wal: 'Crash recovery with the write-ahead log',
  'cache-aside': 'Cache-aside: hit, miss and invalidation',
  'sd-framework': 'Answer a design question in six steps',
  pool: 'Connection pools: why 3 servers can break a database',
  'loss-curve': 'Loss against training steps for three learning rates',
}

export const isInlineId = (id: string): id is InlineId => id in registry

export function InlineViz({ id }: { id: InlineId }) {
  const V = registry[id]
  return (
    <figure className="inline-viz card" aria-label={INLINE_TITLES[id]}>
      <figcaption><span className="tag">Visual</span> {INLINE_TITLES[id]}</figcaption>
      <Suspense fallback={<Skeleton kind="card" label="Loading visual…" />}><V /></Suspense>
    </figure>
  )
}

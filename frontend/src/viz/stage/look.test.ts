import { describe, expect, it } from 'vitest'
import type { StageScene, StageStep } from '../../types'
import { lookAt } from './look'
import { route } from '../ArchViz'

const step = (o: Partial<StageStep> = {}): StageStep => ({ title: 'T', tag: 'technique', body: ['b'], ...o })
const scene = (steps: StageStep[], extra: Partial<StageScene> = {}): StageScene => ({
  kind: 'stage', id: 's', title: 'S', legend: [{ kind: 'request', label: 'request going in' }], learn: [],
  nodes: [
    { id: 'a', kind: 'cube', x: 0, y: 0, label: 'Browser' },
    { id: 'b', kind: 'cube', x: 1, y: 0, label: 'Server\nsmall line' },
    { id: 'c', kind: 'cube', x: 2, y: 0, label: 'Database', from: 2 },
  ],
  links: [], steps, ...extra,
})

describe('lookAt: what to look at is worked out from the step itself', () => {
  it('names the route a packet takes, using the legend wording and the first line of each label', () => {
    const items = lookAt(scene([step(), step({ flows: [{ path: ['a', 'b'], kind: 'request' }] })]), 1)
    expect(items[0].text).toBe('request going in: Browser → Server')
    expect(items[0].nodes).toEqual(['a', 'b'])
  })

  it('changes with the step: a node that appears on step 3 is reported there and not before', () => {
    const s = scene([step(), step(), step()])
    expect(lookAt(s, 1).some((i) => /Appears/.test(i.text))).toBe(false)
    expect(lookAt(s, 2).map((i) => i.text)).toContain('Appears: Database')
  })

  it('reports a label that changes, from the old value to the new one', () => {
    const s = scene([step(), step({ set: { a: { label: 'Browser (cached)' } } })])
    expect(lookAt(s, 1).map((i) => i.text)).toContain('Browser changes: Browser → Browser (cached)')
  })

  it('collapses many changed values into one line instead of listing each', () => {
    const nodes = Array.from({ length: 6 }, (_, k) => ({ id: `n${k}`, kind: 'cube' as const, x: k, y: 0, label: String(k) }))
    const set = Object.fromEntries(nodes.map((n) => [n.id, { label: `x${n.label}` }]))
    const s = scene([step(), step({ set })], { nodes })
    expect(lookAt(s, 1).map((i) => i.text)).toContain('6 values change')
  })

  it('says a node is down or overloaded', () => {
    const s = scene([step(), step({ set: { b: { status: 'down' } } }), step({ set: { b: { status: 'hot' } } })])
    expect(lookAt(s, 1).map((i) => i.text)).toContain('Server is down')
    expect(lookAt(s, 2).map((i) => i.text)).toContain('Server is overloaded')
  })

  it('lines written for a step win over the worked-out ones, and are capped at five', () => {
    const s = scene([step({ look: ['one', 'two', 'three', 'four', 'five', 'six'], flows: [{ path: ['a', 'b'], kind: 'request' }] })])
    expect(lookAt(s, 0).map((i) => i.text)).toEqual(['one', 'two', 'three', 'four', 'five'])
  })

  it('never returns an empty panel', () => {
    const s = scene([step({ title: 'Nothing moves' }), step({ title: 'Still nothing', short: 'Still' })])
    expect(lookAt(s, 1)[0].text).toBe('Still')
  })

  it('does not report a flow that has no named nodes', () => {
    const s = scene([step({ flows: [{ path: ['a', 'zz'], kind: 'request' }] })])
    expect(lookAt(s, 0).some((i) => /→/.test(i.text))).toBe(false)
  })
})

describe('route: orthogonal arrows for the architecture diagrams', () => {
  const box = (id: string, cx: number, cy: number, w = 100, h = 50) => ({ id, cx, cy, w, h, zone: false })
  it('goes straight between two cards on the same row, edge to edge', () => {
    expect(route(box('a', 0, 0), box('b', 300, 0))).toEqual([{ x: 50, y: 0 }, { x: 250, y: 0 }])
  })
  it('goes straight down between two cards in a column', () => {
    expect(route(box('a', 0, 0), box('b', 0, 200))).toEqual([{ x: 0, y: 25 }, { x: 0, y: 175 }])
  })
  it('uses right angles only when the cards are offset', () => {
    const p = route(box('a', 0, 0), box('b', 300, 100))
    expect(p.length).toBe(4)
    for (let k = 1; k < p.length; k++) expect(p[k].x === p[k - 1].x || p[k].y === p[k - 1].y).toBe(true)
  })
  it('a return lane goes around the outside, below both cards', () => {
    const p = route(box('a', 300, 0), box('b', 0, 0), 'below')
    expect(p[1].y).toBeGreaterThan(25)
    expect(p[0].y).toBe(25)
    expect(p[3].y).toBe(25)
  })
})

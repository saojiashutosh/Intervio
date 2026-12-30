import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import type { ClassMember, NodePatch, StageNode, StageScene, StageStep, TableRow } from '../../types'
import { ArchCanvas } from '../ArchViz'
import { SeqCanvas } from '../SeqViz'
import { ChartCanvas, niceTicks, panelAt } from '../ChartViz'
import { PipelineStrip, StateTrail, stageState } from './strips'
import { foldState } from './geometry'
import { classMeasure, tableMeasure } from './draw'

afterEach(cleanup)

const step = (o: Partial<StageStep> = {}): StageStep => ({ title: 'T', tag: 'technique', body: ['b'], ...o })
const scene = (nodes: StageNode[], steps: StageStep[], extra: Partial<StageScene> = {}): StageScene => ({
  kind: 'stage', id: 's', title: 'S', legend: [{ kind: 'request', label: 'request' }, { kind: 'fail', label: 'refused' }, { kind: 'sync', label: 'switch' }], learn: [], nodes, links: [], steps, ...extra,
})
const props = (sc: StageScene, i: number) => ({ scene: sc, step: sc.steps[i], i, patch: foldState(sc, i).patch as Record<string, NodePatch>, svgRef: { current: null }, replay: 0, still: true, rate: 1 })
const row = (id: string, cells: string[], op?: TableRow['op'], hot?: number[]): TableRow => ({ id, cells, op, hot })

describe('TableCard (inside the architecture renderer)', () => {
  const table: StageNode = { id: 't', kind: 'table', x: 2, y: 1, label: 'accounts\nthe table', table: { cols: ['name', 'balance'], rows: [row('a', ['Ana', '500']), row('b', ['Bo', '200'])] } }
  const sc = scene([table], [
    step(),
    step({ set: { t: { rows: [row('a', ['Ana', '400'], 'update', [1]), row('b', ['Bo', '200']), row('c', ['Cy', '50'], 'insert')] } } }),
    step({ set: { t: { rows: [row('a', ['Ana', '400']), row('c', ['Cy', '50'], 'delete')], sort: { col: 1, dir: 'desc' } } } }),
  ], { arch: {} })

  it('draws the columns and one line per row, marking what happens to each row', () => {
    const { container, rerender } = render(<svg><ArchCanvas {...props(sc, 0)} /></svg>)
    expect([...container.querySelectorAll('.tbl-col')].map((e) => e.textContent)).toEqual(['name', 'balance'])
    expect(container.querySelectorAll('.tbl-row').length).toBe(2)
    expect(container.querySelectorAll('.tbl-row.op-none').length).toBe(2)
    rerender(<svg><ArchCanvas {...props(sc, 1)} /></svg>)
    expect(container.querySelectorAll('.tbl-row').length).toBe(3)
    expect(container.querySelector('.tbl-row.op-update')?.textContent).toContain('400')
    expect(container.querySelector('.tbl-row.op-insert')?.textContent).toContain('Cy')
    expect(container.querySelectorAll('.tbl-hot').length).toBe(1)
    rerender(<svg><ArchCanvas {...props(sc, 2)} /></svg>)
    expect(container.querySelector('.tbl-row.op-delete')?.textContent).toContain('Cy')
    expect(container.querySelectorAll('.tbl-col')[1].textContent).toMatch(/▼/)   // the sorted column says so
  })

  it('keeps one size however many rows a step shows, so the picture does not jump', () => {
    const a = tableMeasure(table, sc), b = tableMeasure(table, scene([table], [step(), step({ set: { t: { rows: [row('a', ['Ana', '1'])] } } })]))
    expect(a.h).toBe(56 + 22 + 3 * 22 + 12)    // head, column row, the three rows of its fullest step, padding
    expect(a.h).toBeGreaterThan(b.h)
    expect(a.w).toBeGreaterThanOrEqual(214)
  })
})

describe('ClassCard (inside the architecture renderer)', () => {
  const mem = (id: string, text: string, sec: ClassMember['sec'], op?: ClassMember['op']): ClassMember => ({ id, text, sec, op })
  const node: StageNode = { id: 'c', kind: 'class', x: 2, y: 1, label: 'Order\nthe class', cls: { members: [mem('db', 'db: Database', 'field'), mem('save', 'save(order)', 'method'), mem('mail', 'send_email(order)', 'method', 'update')] } }
  const sc = scene([node], [
    step(),
    step({ set: { c: { members: [mem('db', 'db: Database', 'field'), mem('save', 'save(order)', 'method'), mem('mail', 'send_email(order)', 'method', 'delete'), mem('init', '__init__(self, notifier)', 'method', 'insert')] } } }),
    step({ set: { c: { members: [mem('save', 'save(order)', 'method', 'read')] } } }),
  ], { arch: {} })

  it('draws the title, the fields above a line and the methods below it, and marks what happens to each line', () => {
    const { container, rerender } = render(<svg><ArchCanvas {...props(sc, 0)} /></svg>)
    expect(container.querySelector('[data-node="c"] .arch-title')?.textContent).toBe('Order')
    expect(container.querySelectorAll('.cls-row.sec-field').length).toBe(1)
    expect(container.querySelectorAll('.cls-row.sec-method').length).toBe(2)
    expect(container.querySelectorAll('.cls-line').length).toBe(1)
    expect(container.querySelector('.cls-row.op-update')?.textContent).toContain('send_email')
    rerender(<svg><ArchCanvas {...props(sc, 1)} /></svg>)
    expect(container.querySelector('.cls-row.op-delete')?.textContent).toContain('send_email')
    expect(container.querySelector('.cls-row.op-insert')?.textContent).toContain('__init__')
    rerender(<svg><ArchCanvas {...props(sc, 2)} /></svg>)
    expect(container.querySelectorAll('.cls-row').length).toBe(1)
    expect(container.querySelector('.cls-row.op-read')?.textContent).toContain('save(order)')
  })

  it('keeps one size however many lines a step shows, and is wide enough for the longest line it ever shows', () => {
    const lone = classMeasure(node, scene([node], [step(), step({ set: { c: { members: [mem('save', 'save(order)', 'method')] } } })]))
    const full = classMeasure(node, sc)
    expect(full.fields).toBe(1)
    expect(full.methods).toBe(3)
    expect(full.h).toBeGreaterThan(lone.h)
    expect(full.w).toBeGreaterThanOrEqual('__init__(self, notifier)'.length * 7)
  })
})

describe('ChartCanvas (chart scene)', () => {
  const panels = [
    { id: 'a', title: 'Left', x: { label: 'step', min: 0, max: 4 }, y: { label: 'loss', min: 0, max: 10 }, series: [
      { id: 'run', label: 'run', tone: 'blue' as const, pts: [[0, 8], [1, 4], [2, 2], [3, 1], [4, 0.5]] as [number, number][] },
      { id: 'pts', tone: 'purple' as const, kind: 'dots' as const, pts: [[1, 1], [2, 2]] as [number, number][] }] },
    { id: 'b', title: 'Right', x: { label: 'w', min: 0, max: 5 }, y: { label: 'loss', min: 0.1, max: 1000, log: true, ticks: [0.1, 10, 1000] }, series: [{ id: 'bowl', pts: [[0, 5], [5, 5]] as [number, number][] }] },
  ]
  const sc = scene([{ id: 'n', kind: 'cube', x: 0, y: 0, label: 'N' }], [
    step({ chart: { a: { show: ['pts'] }, b: { show: [], note: 'Nothing yet' } } }),
    step({ chart: { a: { show: [{ id: 'run', upto: 2 }], marks: [{ id: 'm', kind: 'dot', at: [1, 4], label: 'now' }] } } }),
    step(),
    step({ chart: { a: { show: ['run'], marks: [{ id: 'm', kind: 'dot', at: [4, 0.5] }, { id: 'zone', kind: 'band', at: [2, 0], to: [4, 3], label: 'flat' }, { id: 'tan', kind: 'line', at: [0, 9], to: [1, 3], label: 'slope' }] } } }),
  ], { chart: { panels } })

  it('draws every panel with its axes, only the series a step lists, and the first n points of a growing series', () => {
    const { container, rerender } = render(<ChartCanvas {...props(sc, 0)} />)
    expect(container.querySelectorAll('.chart-card').length).toBe(2)
    expect([...container.querySelectorAll('.chart-title')].map((e) => e.textContent)).toEqual(['Left', 'Right'])
    expect(container.querySelectorAll('.chart-dots circle').length).toBe(2)
    expect(container.querySelector('.chart-series')).toBeNull()
    expect(container.querySelector('.chart-empty')?.textContent).toBe('Nothing yet')
    rerender(<ChartCanvas {...props(sc, 1)} />)
    expect(container.querySelector('.chart-series')!.getAttribute('d')!.split('L').length).toBe(2)     // 2 points: one move and one line
    expect(container.querySelector('.chart-dot text')?.textContent).toBe('now')
    rerender(<ChartCanvas {...props(sc, 3)} />)
    expect(container.querySelector('.chart-series')!.getAttribute('d')!.split('L').length).toBe(5)
    expect(container.querySelector('.chart-band')).not.toBeNull()
    expect(container.querySelector('.chart-mark-line')).not.toBeNull()
    expect(container.querySelector('.chart-dot')!.getAttribute('style')).toMatch(/translate/)
  })

  it('a step that says nothing about a panel leaves it as it was, and a log axis puts ticks where they belong', () => {
    expect(panelAt(sc, 'a', 2)).toBe(panelAt(sc, 'a', 1))
    const { container } = render(<ChartCanvas {...props(sc, 2)} />)
    expect([...container.querySelectorAll('.chart-card')[1].querySelectorAll('.chart-tick')].map((e) => e.textContent)).toContain('1,000')
    const ys = [...container.querySelectorAll('.chart-card')[1].querySelectorAll('.chart-axes text.chart-tick')].filter((e) => ['0.1', '10', '1,000'].includes(e.textContent ?? '')).map((e) => Number(e.getAttribute('y')))
    expect(ys[0]).toBeGreaterThan(ys[1])
    expect(ys[1]).toBeGreaterThan(ys[2])
    expect(ys[0] - ys[1]).toBeCloseTo(ys[1] - ys[2], 0)      // 0.1 to 10 and 10 to 1000 are equal distances on a log scale
  })

  it('repeats the data in words for a screen reader, and picks round tick values', () => {
    const { container } = render(<ChartCanvas {...props(sc, 3)} />)
    const text = container.querySelector('.sr-only')!.textContent!
    expect(text).toMatch(/Left: loss against step/)
    expect(text).toMatch(/run: 5 points, from 0, 8 to 4, 0.5/)
    expect(text).toMatch(/band flat/)
    expect(niceTicks(0, 60)).toEqual([0, 20, 40, 60])
    expect(niceTicks(0, 1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
  })
})

describe('SeqCanvas (sequence diagram)', () => {
  const people: StageNode[] = [
    { id: 'a', kind: 'cube', x: 0, y: 0, label: 'Client' }, { id: 'b', kind: 'cube', x: 1, y: 0, label: 'Server' }, { id: 'c', kind: 'cube', x: 2, y: 0, label: 'Worker', from: 1 },
  ]
  const links = [
    { a: 'a', b: 'b', label: 'GET /', from: 0, until: 0, kind: 'request' }, { a: 'b', b: 'a', label: '200 OK', from: 0, until: 0, dash: true, kind: 'response' },
    { a: 'b', b: 'c', label: 'enqueue', from: 1, until: 1, kind: 'request' }, { a: 'c', b: 'c', label: 'retry later', from: 1, until: 1, kind: 'fail' },
  ]
  const sc = scene(people, [step(), step({ set: { c: { pill: { text: 'busy', tone: 'orange' } } } })], { seq: {}, links })

  it('shows only the messages of the step you are on, and a participant only from its step', () => {
    const { container, rerender } = render(<SeqCanvas {...props(sc, 0)} />)
    expect([...container.querySelectorAll('.seq-msg text')].map((e) => e.textContent)).toEqual(['GET /', '200 OK'])
    expect(container.querySelector('[data-node="c"]')?.classList.contains('gone')).toBe(true)
    rerender(<SeqCanvas {...props(sc, 1)} />)
    expect([...container.querySelectorAll('.seq-msg text')].map((e) => e.textContent)).toEqual(['enqueue', 'retry later'])
    expect(container.querySelector('[data-node="c"]')?.classList.contains('gone')).toBe(false)
  })

  it('tells a reply from a request, and draws an activation bar where a message wakes a participant', () => {
    const { container } = render(<SeqCanvas {...props(sc, 0)} />)
    const msgs = container.querySelectorAll('.seq-msg')
    expect(msgs[0].classList.contains('dash')).toBe(false)
    expect(msgs[1].classList.contains('dash')).toBe(true)
    expect(msgs[0].classList.contains('pk-request')).toBe(true)
    expect(container.querySelectorAll('.seq-bar').length).toBe(1)     // the server is awake from the request until its reply
  })

  it('keeps earlier messages when the scene says so, so the diagram grows', () => {
    const grow = scene(people, sc.steps, { seq: { keep: true }, links: links.map((l) => ({ ...l, until: undefined })) })
    const { container } = render(<SeqCanvas {...props(grow, 1)} />)
    expect(container.querySelectorAll('.seq-msg').length).toBe(4)
    expect(container.querySelectorAll('.seq-msg.fresh').length).toBe(2)     // only this step's messages are lit
  })

  it('draws an error as its own colour and a participant that has failed as down', () => {
    const bad = scene(people, [step(), step({ set: { c: { status: 'down' } } })], { seq: {}, links })
    const { container } = render(<SeqCanvas {...props(bad, 1)} />)
    expect(container.querySelector('.seq-msg.pk-fail')).not.toBeNull()
    expect(container.querySelector('[data-node="c"]')?.classList.contains('as-down')).toBe(true)
    expect(container.querySelector('.seq-life.down')).not.toBeNull()
  })
})

describe('StateTrail (state diagram)', () => {
  const nodes: StageNode[] = [
    { id: 'idle', kind: 'cube', x: 0, y: 0, label: 'Idle\nno credit' }, { id: 'has', kind: 'cube', x: 1, y: 0, label: 'HasMoney' }, { id: 'off', kind: 'cube', x: 2, y: 0, label: 'Off', from: 2 },
  ]
  const sc = scene(nodes, [
    step({ set: { idle: { status: 'live' }, has: { status: 'ok' } } }),
    step({ set: { idle: { status: 'ok' }, has: { status: 'live' } } }),
    step({ set: { has: { status: 'ok' }, off: { status: 'live', pill: { text: 'refuses everything', tone: 'red' } } }, flows: [{ path: ['x', 'off'], kind: 'fail' }] }),
  ], { arch: {}, state: { states: ['idle', 'has', 'off'] } })

  it('lists the states visited so far, in order, and marks the current one', () => {
    const { container, rerender } = render(<StateTrail scene={sc} i={0} />)
    expect([...container.querySelectorAll('li.chip')].map((e) => e.textContent)).toEqual(['Idle'])
    rerender(<StateTrail scene={sc} i={1} />)
    expect([...container.querySelectorAll('li.chip')].map((e) => e.textContent)).toEqual(['Idle', 'HasMoney'])
    expect(container.querySelector('li.chip.cur')?.textContent).toBe('HasMoney')
  })

  it('shows a refusal as a red chip, using the note on the state that refused', () => {
    const { container } = render(<StateTrail scene={sc} i={2} />)
    expect(container.querySelector('li.chip.bad')?.textContent).toContain('refuses everything')
    expect(container.querySelector('li.chip.cur')?.textContent).toBe('Off')
  })
})

describe('PipelineStrip', () => {
  const nodes: StageNode[] = ['a', 'b', 'c', 'd'].map((id, k) => ({ id, kind: 'cube', x: k, y: 0, label: id.toUpperCase() }))
  const sc = scene(nodes, [step()], { arch: {}, pipe: { stages: ['a', 'b', 'c', 'd'] } })
  it('reads each stage as done, running, retrying, failed or skipped from its card', () => {
    expect(stageState({ status: 'ok', pill: { text: 'x', tone: 'green', icon: 'check' } })).toBe('done')
    expect(stageState({ status: 'live' })).toBe('running')
    expect(stageState({ status: 'live', pill: { text: 'retry 2 of 3', tone: 'orange', icon: 'repeat' } })).toBe('retry')
    expect(stageState({ status: 'down' })).toBe('failed')
    expect(stageState({ status: 'dim' })).toBe('skipped')
    expect(stageState(undefined)).toBe('waiting')
  })
  it('lists the stages in order with the state of each', () => {
    const patch: Record<string, NodePatch> = { a: { status: 'ok', pill: { text: '12 rows', tone: 'green' } }, b: { status: 'down' }, c: { status: 'dim' }, d: { status: 'dim' } }
    const { container } = render(<PipelineStrip scene={sc} i={0} patch={patch} />)
    expect([...container.querySelectorAll('li.chip')].map((e) => e.getAttribute('class')?.replace('chip ', ''))).toEqual(['st-done', 'st-failed', 'st-skipped', 'st-skipped'])
    expect(container.querySelector('[data-stage="a"]')?.textContent).toContain('12 rows')
  })
})

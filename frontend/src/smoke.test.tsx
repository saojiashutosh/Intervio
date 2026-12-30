// Render smoke test: mounts the real <App/> against the live Django API (http://127.0.0.1:8000)
// and visits every page and every animation. Fails on any crash or error-boundary screen.
// Run:  npm test   (Django must be running)
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from './App'

// The real runner needs a Web Worker and downloads Python (checked in a real browser). Here it is replaced by a controllable fake.
const runMock = vi.hoisted(() => ({ next: { results: [] as { name: string; ok: boolean; error?: string }[] } as { results: { name: string; ok: boolean; error?: string }[]; stopped?: boolean; error?: string } }))
vi.mock('./lib/pyrunner', () => ({ stopRun: () => {}, runCases: async (_p: string, _c: string, cases: { name: string }[], onStatus?: (s: string) => void) => { onStatus?.('running'); return runMock.next.results.length || runMock.next.stopped || runMock.next.error ? runMock.next : { results: cases.map((c) => ({ name: c.name, ok: true })) } } }))

const API = 'http://127.0.0.1:8000'

beforeAll(() => {
  const real = globalThis.fetch
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    real(typeof input === 'string' && input.startsWith('/') ? API + input : input, init))
  window.scrollTo = () => {}
})
afterEach(() => { cleanup(); localStorage.clear() })

const IGNORED = /not wrapped in act|ReactDOMTestUtils/

/** Click the stage's own Next button n times. */
/** The first button with this name that is not part of the lesson's own step bar or Back/Continue bar. */
const pick = (name: RegExp | string) => screen.getAllByRole('button', { name }).filter((b) => !b.closest('nav.lesson-steps, .lesson-nav'))[0]
const stageNext = (c: HTMLElement, n: number) => {
  for (let i = 0; i < n; i++) {
    const b = c.querySelector<HTMLButtonElement>('.stage-nav .primary')
    if (b && !b.disabled) fireEvent.click(b)
  }
}
/** Queries scoped to the old interactive widget, which now sits in a collapsible lab under the stage. */
const inLab = (c: HTMLElement) => { const d = c.querySelector('details.lab') as HTMLDetailsElement; d.open = true; return within(d) }

async function visit(path: string, expectText: RegExp) {
  // A lesson opens on its first step (the story). Tests that look at the animation open the Watch step directly.
  if (/^\/concept\/[^?#]+(#.*)?$/.test(path) && /Interactive/.test(String(expectText))) path = path.replace(/^([^#]+)/, '$1?s=watch')
  window.history.pushState({}, '', path)
  const errors: string[] = []
  const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    const msg = a.map(String).join(' ')
    if (!IGNORED.test(msg)) errors.push(msg)
  })
  try {
    const { container } = render(<App />)
    await waitFor(() => expect(container.textContent).toMatch(expectText), { timeout: 15000 })
    // Lazy chunks load in any order. Wait for the main animation so "first Next-step button" means that one.
    if (/Interactive/.test(String(expectText))) await waitFor(() => expect(container.querySelector('section.viz')?.textContent).not.toMatch(/Loading animation/), { timeout: 15000 })
    // The old widget in the lab loads in its own chunk: wait for it too, or a quick test clicks before it exists.
    if (/Interactive/.test(String(expectText))) await waitFor(() => { const lab = container.querySelector('details.lab'); if (lab) expect(lab.textContent).not.toMatch(/Loading/) }, { timeout: 15000 })
    // Visuals inside the text load in their own chunks: wait until no "Loading" placeholder is left.
    await waitFor(() => expect(container.textContent).not.toMatch(/Loading visual…|Loading animation…/), { timeout: 15000 })
    expect(container.querySelector('[role=alert]'), 'error boundary is showing').toBeNull()
    expect(errors, 'console errors').toEqual([])
    return container
  } finally { spy.mockRestore() }
}

describe('pages render', () => {
  const pages: [string, RegExp][] = [
    ['/', /Learn how it really works/],
    ['/domains', /What to know, by domain/],
    ['/sources', /Sources & how much to trust/],
    ['/practice', /SQL practice/],
    ['/projects', /Capstone: production-style Django API/],
    ['/interview', /Interview drill/],
    ['/login', /Sign in/],
    ['/no-such-page', /Page not found/],
  ]
  it.each(pages)('%s', async (path, text) => { await visit(path, text) })
})

describe('every concept page renders', () => {
  const slugs = ['er-modelling', 'keys', 'normalization', 'denormalization', 'data-types', 'constraints', 'sql-vs-nosql', 'explain', 'indexing',
    'acid', 'isolation', 'locks-mvcc', 'replication', 'sharding', 'consistency', 'django-orm', 'drf-api', 'celery-async', 'web-security']
  it.each(slugs)('/concept/%s', async (slug) => {
    const c = await visit(`/concept/${slug}?s=finish`, /Why this priority\?/)
    expect(c.textContent).toMatch(/Read & refer/)
    cleanup()
    const q = await visit(`/concept/${slug}?s=check`, /interview questions/i)
    expect(q.textContent).toMatch(/interview questions/i)
  })
})

describe('domains page', () => {
  it('cites sources and links to lessons', async () => {
    const c = await visit('/domains', /What to know, by domain/)
    expect(c.querySelectorAll('.cite').length).toBeGreaterThan(5)
    expect(c.textContent).toMatch(/Learn in Intervio/)
  })
})

describe('animations respond to interaction', () => {
  const click = (name: RegExp) => fireEvent.click(pick(name))

  it('N+1: switching strategy changes the query count', async () => {
    const c = await visit('/concept/django-orm', /Interactive/)
    const lab = inLab(c)
    await lab.findAllByText(/queries:/)
    fireEvent.click(lab.getAllByRole('button', { name: /Run the page/ })[0])
    await waitFor(() => expect(c.querySelector('.querylog code')).not.toBeNull())
    fireEvent.click(lab.getAllByRole('button', { name: /select_related/ })[0])
    await waitFor(() => expect(c.textContent).toMatch(/1 query no matter how many orders/))
  })
  it('on_commit race: steps through both versions', async () => {
    const c = await visit('/concept/celery-async', /Interactive/)
    const lab = inLab(c)
    await lab.findAllByText(/Web request/)
    for (let i = 0; i < 3; i++) fireEvent.click(lab.getAllByRole('button', { name: /next step/i })[0])
    await waitFor(() => expect(c.textContent).toMatch(/DoesNotExist/))
    fireEvent.click(lab.getAllByRole('button', { name: /transaction\.on_commit/ })[0])
    await waitFor(() => expect(c.textContent).not.toMatch(/FAILED/))
  })
  it('lock race: naive then atomic', async () => {
    const c = await visit('/concept/locks-mvcc', /Interactive/)
    const lab = inLab(c)
    await lab.findAllByText(/Buyer|Predict/)
    for (let i = 0; i < 4; i++) fireEvent.click(lab.getAllByRole('button', { name: /next step/i })[0])
    await waitFor(() => expect(c.textContent).toMatch(/Oversold/))
    fireEvent.click(lab.getAllByRole('button', { name: /Atomic conditional UPDATE/ })[0])
    await waitFor(() => expect(c.querySelector('.bubble')).toBeNull())
  })
  it('isolation: both levels', async () => {
    const c = await visit('/concept/isolation', /Interactive/)
    for (let i = 0; i < 4; i++) click(/next step/i)
    await waitFor(() => expect(c.textContent).toMatch(/Non-repeatable read/))
    click(/REPEATABLE READ/)
    for (let i = 0; i < 4; i++) click(/next step/i)
    await waitFor(() => expect(c.textContent).toMatch(/Stable snapshot/))
  })
  it('index: seq scan, btree, low selectivity', async () => {
    const c = await visit('/concept/indexing', /Interactive/)
    click(/B-tree Index Scan/)
    expect(c.textContent).toMatch(/root → internal → leaf/)
    const sliders = c.querySelectorAll('input[type=range]')
    fireEvent.change(sliders[sliders.length - 1], { target: { value: '60' } })
    await waitFor(() => expect(c.textContent).toMatch(/Sequential scan/))
  })
  it('replication: write then crash the primary', async () => {
    const c = await visit('/concept/replication', /Interactive/)
    click(/Place order/)
    click(/Crash primary/)
    await waitFor(() => expect(c.textContent).toMatch(/GONE|Nothing lost|rejected|failed and the client retries|Zero confirmed/))
  })
  it('sharding: every strategy renders bars', async () => {
    const c = await visit('/concept/sharding', /Interactive/)
    click(/created_at range/)
    await waitFor(() => expect(c.textContent).toMatch(/hotspot/))
    click(/tenant_id/)
    expect(c.querySelectorAll('.bar').length).toBeGreaterThan(1)
  })
})

describe('error boundary', () => {
  it('shows a recoverable message instead of a blank page when a page throws', async () => {
    const { ErrorBoundary } = await import('./components/ErrorBoundary')
    const Bomb = () => { throw new Error('boom') }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(<ErrorBoundary><Bomb /></ErrorBoundary>)
    spy.mockRestore()
    expect(container.querySelector('[role=alert]')?.textContent).toMatch(/Something went wrong/)
    expect(container.textContent).toMatch(/boom/)
    expect(screen.getByRole('button', { name: /reload/i })).toBeTruthy()
  })
})

describe('every concept has an animation', () => {
  it('shows the Interactive panel on every concept page', async () => {
    const res = await fetch('/api/content/')
    const content = await res.json() as { concepts: { slug: string; viz: string }[] }
    expect(content.concepts.length).toBeGreaterThanOrEqual(21)
    expect(content.concepts.filter((c) => !c.viz)).toEqual([])
  })
})

describe('new animations respond to interaction', () => {
  const click = (name: RegExp | string) => fireEvent.click(pick(name))
  const steps = (n: number) => { for (let i = 0; i < n; i++) click(/next step/i) }

  it('er: junction table rejects a duplicate pairing', async () => {
    const c = await visit('/concept/er-modelling', /Interactive/)
    click('Add another order for Asha')
    await waitFor(() => expect(c.textContent).toMatch(/Many orders may point at the same customer/))
    click('Many-to-many'); click('Tag Mouse as Gaming'); click('Tag Mouse as Gaming')
    await waitFor(() => expect(c.textContent).toMatch(/duplicate key value/))
  })
  it('fk: invalid reference is rejected and CASCADE deletes children', async () => {
    const c = await visit('/concept/keys', /Interactive/)
    click(/^INSERT$/)
    await waitFor(() => expect(c.textContent).toMatch(/violates foreign key constraint "orders_customer_id_fkey"/))
    fireEvent.change(c.querySelectorAll('select:not(.player select)')[1], { target: { value: 'CASCADE' } })  // [new customer, ON DELETE mode, customer to delete]
    click(/^DELETE$/)
    await waitFor(() => expect(c.textContent).toMatch(/2 order\(s\) were deleted/))
  })
  it('fk: RESTRICT blocks deleting a referenced customer', async () => {
    const c = await visit('/concept/keys', /Interactive/)
    click(/^DELETE$/)
    await waitFor(() => expect(c.textContent).toMatch(/is still referenced from table "orders"/))
  })
  it('normalize: flat table drifts, normalized table does not', async () => {
    const c = await visit('/concept/normalization', /Interactive/)
    click('Asha moves to Pune')
    await waitFor(() => expect(c.textContent).toMatch(/update anomaly/), { timeout: 15000 })
    click('Normalized (3NF)'); click('Asha moves to Pune')
    await waitFor(() => expect(c.textContent).toMatch(/1 row changed/))
  })
  it('normalize: every normal form 1NF to 5NF can be broken and fixed', async () => {
    const c = await visit('/concept/normalization', /Interactive/)
    click(/Climb the normal forms/)
    const cases: [string, RegExp, RegExp][] = [
      ['1NF', /555-0101, 555-0102/, /student_phones/],
      ['2NF', /student_name/, /enrollments/],
      ['3NF', /dept_name/, /departments/],
      ['BCNF', /tutoring/, /tutor_subject/],
      ['4NF', /employee_profile/, /employee_languages/],
      ['5NF', /sales \(a rep sells/, /company_product/],
    ]
    for (const [id, broken, fixed] of cases) {
      click(id)
      await waitFor(() => expect(c.textContent).toMatch(broken))
      click(new RegExp(`Fix it: normalize to ${id}`))
      await waitFor(() => expect(c.textContent).toMatch(fixed))
      expect(c.textContent).toMatch(/Normalized\./)
    }
    click('4NF'); click("Add skill 'Go'")
    await waitFor(() => expect(c.textContent).toMatch(/Adding Go forced 2 new rows/))
    click(/Fix it: normalize to 4NF/)
    await waitFor(() => expect(c.textContent).toMatch(/Adding Go = 1 new row/))
  })
  it('constraints: ON rejects bad rows, OFF stores them', async () => {
    const c = await visit('/concept/constraints', /Interactive/)
    click('Negative price')
    await waitFor(() => expect(c.textContent).toMatch(/products_price_check/))
    click(/Constraints OFF/); click('Negative price')
    await waitFor(() => expect(c.textContent).toMatch(/invalid rows stored:\s*1/))
  })
  it('denorm: price change rewrites the invoice unless snapshotted', async () => {
    const c = await visit('/concept/denormalization', /Interactive/)
    click(/Catalogue price rises/)
    await waitFor(() => expect(c.textContent).toMatch(/Total ₹1,300/))
    click(/Snapshot unit_price/)
    await waitFor(() => expect(c.textContent).toMatch(/Total ₹1,000/))
  })
  it('types: floats drift; NULL logic table renders', async () => {
    const c = await visit('/concept/data-types', /Interactive/)
    click(/Add ₹0\.10/); click(/Add ₹0\.10/); click(/Add ₹0\.10/)
    await waitFor(() => expect(c.textContent).toMatch(/0\.30000000000000004/))
    click(/NULL logic/)
    await waitFor(() => expect(c.querySelectorAll('.nulltable tbody tr').length).toBe(3))
  })
  it('sqlnosql: picking the right store is scored', async () => {
    const c = await visit('/concept/sql-vs-nosql', /Interactive/)
    click('PostgreSQL')
    await waitFor(() => expect(c.textContent).toMatch(/Correct\./))
    expect(c.textContent).toMatch(/score:\s*1/)
  })
  it('plan: steps leaf-first and shows the stale statistics tell', async () => {
    const c = await visit('/concept/explain', /Interactive/)
    steps(1)
    await waitFor(() => expect(c.textContent).toMatch(/Step 1: Seq Scan on products/))
    click('Stale statistics'); steps(1)
    await waitFor(() => expect(c.textContent).toMatch(/stale statistics/i))
  })
  it('atomic: rollback restores the state only inside a transaction', async () => {
    const c = await visit('/concept/acid', /Interactive/)
    steps(4)
    await waitFor(() => expect(c.textContent).toMatch(/Inconsistent state/))
    click(/transaction\.atomic\(\)/); steps(6)
    await waitFor(() => expect(c.textContent).toMatch(/Atomicity: all steps happen or none do/))
  })
  it('cache: invalidating before commit leaves a stale value', async () => {
    const c = await visit('/concept/consistency', /Interactive/)
    steps(4)
    await waitFor(() => expect(c.textContent).toMatch(/STALE/))
  })
  it('pagination: offset repeats rows after inserts, cursor does not', async () => {
    const c = await visit('/concept/drf-api', /Interactive/)
    click('A new order arrives'); click('A new order arrives'); click('Load next page')
    await waitFor(() => expect(c.textContent).toMatch(/shown more than once/))
    expect(c.textContent).toMatch(/no duplicates or gaps so far/)
  })
  it('security: injection leaks all rows, IDOR leaks another order', async () => {
    const c = await visit('/concept/web-security', /Interactive/)
    const lab = inLab(c)
    await waitFor(() => expect(c.textContent).toMatch(/Every customer leaked/))
    fireEvent.click(lab.getAllByRole('button', { name: /IDOR/ })[0])
    await waitFor(() => expect(c.textContent).toMatch(/Asha just read Ravi's order/))
    fireEvent.click(lab.getAllByRole('button', { name: /Authorizes the object/ })[0])
    await waitFor(() => expect(c.textContent).toMatch(/404/))
  })
})

describe('visuals embedded in lessons', () => {
  const click = (name: RegExp | string) => fireEvent.click(pick(name))
  /** Work inside one embedded visual (pages also contain older animations with their own buttons). */
  const fig = async (label: string) => within(await screen.findByLabelText(label))
  const press = (f: ReturnType<typeof within>, name: RegExp | string, times = 1) => { for (let i = 0; i < times; i++) fireEvent.click(f.getByRole('button', { name })) }
  const next = (f: ReturnType<typeof within>, n: number) => press(f, /next step/i, n)

  it('er: all four embedded visuals render, and each one responds', async () => {
    const c = await visit('/concept/er-modelling?s=read', /Understand it/)
    for (const t of [/What each part of an ER drawing becomes/, /Read crow's-foot notation/, 'Where does the foreign key go?', /Design a schema step by step/]) {
      await screen.findByLabelText(t)
    }
    click('Relationship')
    await waitFor(() => expect(c.textContent).toMatch(/Becomes a FOREIGN KEY column/))
    click('Zero or many'); click('Zero or many')
    await waitFor(() => expect(c.textContent).toMatch(/Type:\s*many-to-many/))
    next(await fig('Design a schema step by step'), 5)
    await waitFor(() => expect(c.textContent).toMatch(/Step 5: Add primary and foreign keys/))
    expect(c.textContent).toMatch(/book_authors/)
  })
  it('keys: each join type keeps different rows', async () => {
    const c = await visit('/concept/keys?s=read', /Understand it/)
    await screen.findByLabelText(/See which rows each JOIN keeps/)
    await waitFor(() => expect(c.textContent).toMatch(/Result: 2 rows/))
    click('LEFT JOIN'); await waitFor(() => expect(c.textContent).toMatch(/Result: 3 rows/))
    click('FULL JOIN'); await waitFor(() => expect(c.textContent).toMatch(/Result: 4 rows/))
  })
  it('normalization: flat table decomposes and the update touches one row', async () => {
    const c = await visit('/concept/normalization?s=read', /Understand it/)
    next(await fig('Normalize a flat table, step by step'), 4)
    await waitFor(() => expect(c.textContent).toMatch(/Asha moves to Mumbai/))
    expect(c.textContent).toMatch(/→ 1 row/)
  })
  it('indexing: a query that skips the first column cannot use the composite index', async () => {
    const c = await visit('/concept/indexing?s=read', /Understand it/)
    await screen.findByLabelText(/leftmost-prefix rule/)
    await waitFor(() => expect(c.textContent).toMatch(/Index range scan/))
    click("status = 'paid'")
    await waitFor(() => expect(c.textContent).toMatch(/Full index scan/))
  })
  it('locks: MVCC steps through to VACUUM, deadlock ends in an abort', async () => {
    const c = await visit('/concept/locks-mvcc?s=read', /Understand it/)
    await screen.findByLabelText(/MVCC: how readers and writers avoid each other/)
    next(await fig('MVCC: how readers and writers avoid each other'), 5)
    await waitFor(() => expect(c.textContent).toMatch(/VACUUM removes dead versions/))
    const d = await fig('How a deadlock forms, and how ordering prevents it')
    next(d, 5)
    await waitFor(() => expect(c.textContent).toMatch(/deadlock detected/))
  })
  it('sharding: consistent hashing moves fewer keys than modulo', async () => {
    const c = await visit('/concept/sharding?s=read', /Understand it/)
    await screen.findByLabelText(/Consistent hashing: add a server/)
    click('Add server D')
    await waitFor(() => expect(c.textContent).toMatch(/Consistent hashing \(ring\)2/))
    expect(c.textContent).toMatch(/hash\(key\) mod N9/)
  })
  it('celery, wal and cache-aside visuals render and step', async () => {
    let c = await visit('/concept/celery-async?s=read', /Understand it/)
    const f1 = await fig('What happens to a Celery task'); press(f1, 'Worker crashes mid-task'); next(f1, 5)
    await waitFor(() => expect(c.textContent).toMatch(/emails sent: 2/))
    cleanup()
    c = await visit('/concept/acid?s=read', /Understand it/)
    const f2 = await fig('Crash recovery with the write-ahead log'); next(f2, 6)
    await waitFor(() => expect(c.textContent).toMatch(/That is Durability/))
    cleanup()
    c = await visit('/concept/consistency?s=read', /Understand it/)
    const f3 = await fig('Cache-aside: hit, miss and invalidation'); press(f3, 'Write: invalidate'); next(f3, 4)
    await waitFor(() => expect(c.textContent).toMatch(/cache: product:7 = v2/))
  })
})

describe('system design and production-ops lessons', () => {
  const click = (name: RegExp | string) => fireEvent.click(pick(name))
  const fig = async (label: string) => within(await screen.findByLabelText(label))
  const press = (f: ReturnType<typeof within>, name: RegExp | string, times = 1) => { for (let i = 0; i < times; i++) fireEvent.click(f.getByRole('button', { name })) }

  it('sysdesign: the numbers decide the architecture', async () => {
    const c = await visit('/concept/system-design', /Interactive/)
    const lab = inLab(c)
    const labClick = async (n: string) => fireEvent.click((await lab.findAllByRole('button', { name: n }))[0])
    await labClick('Small SaaS / blog')
    await waitFor(() => expect(c.textContent).toMatch(/One primary can handle the writes\. Do not shard yet/))
    await labClick('Chat app')
    await waitFor(() => expect(c.textContent).toMatch(/Because peak writes .* are above/))
    expect(c.querySelector('.archbox.on')).not.toBeNull()
  })
  it('sd-framework: six steps end at trade-offs', async () => {
    const c = await visit('/concept/system-design?s=read', /Understand it/)
    const f = await fig('Answer a design question in six steps')
    press(f, /next step/i, 6)
    await waitFor(() => expect(c.textContent).toMatch(/Step 6: State trade-offs and failure modes/))
  })
  it('migrate: one-step rename fails, expand-backfill-contract does not', async () => {
    const c = await visit('/concept/prod-ops', /Interactive/)
    const main = inLab(c)
    await main.findAllByRole('button', { name: /next step/i })
    press(main, /next step/i, 3)
    await waitFor(() => expect(c.textContent).toMatch(/column "name" does not exist/))
    press(main, /Expand, backfill, contract/)
    press(main, /next step/i, 6)
    await waitFor(() => expect(c.textContent).toMatch(/Contract: DROP COLUMN name/))
    expect(c.textContent).toMatch(/Done with zero errors/)
  })
  it('pool: too many instances exhaust connections, a pool caps them', async () => {
    const c = await visit('/concept/prod-ops?s=read', /Understand it/)
    const f = await fig('Connection pools: why 3 servers can break a database')
    fireEvent.change(f.getByLabelText('App instances'), { target: { value: '12' } })
    await waitFor(() => expect(c.textContent).toMatch(/too many clients already/))
    press(f, /Shared pool/)
    await waitFor(() => expect(c.textContent).toMatch(/share 40 real connections/))
  })
})

describe('tracks and the new lessons', () => {
  const click = (name: RegExp | string) => fireEvent.click(pick(name))
  const next = (n: number) => { for (let i = 0; i < n; i++) click(/next step/i) }

  it('home groups lessons into tracks', async () => {
    const c = await visit('/', /Learn how it really works/)
    const bar = c.querySelector('nav.trackbar') as HTMLElement
    for (const t of [/Database engineering/, /Python and Django core/, /Behavioral and interview skills/, /Data structures and algorithms/, /Low-level design/, /Git, containers and deployment/]) {
      expect(bar.textContent).toMatch(t)
    }
    expect(c.querySelectorAll('.track').length).toBeGreaterThanOrEqual(4)
    expect(c.textContent).toMatch(/Behavioral Interviews and STAR Stories/)
  })
  it('lessons without SQL do not show an SQL section', async () => {
    const c = await visit('/concept/behavioral-star?s=check', /Check yourself: interview questions/)
    expect(c.textContent).not.toMatch(/In SQL/)
    expect(c.querySelector('#sql')).toBeNull()
    expect(c.querySelector('#django')).toBeNull()
    expect(c.querySelector('#interview')).not.toBeNull()
    expect(c.querySelector('nav.lesson-steps')?.textContent).not.toMatch(/SQL|Code/)
  })
  it('bigo: growth table and the list-vs-set comparison', async () => {
    const c = await visit('/concept/big-o-structures', /Interactive/)
    const lab = inLab(c)
    await waitFor(() => expect(c.textContent).toMatch(/O\(n²\)/))
    fireEvent.click((await lab.findAllByRole('button', { name: /Pick the data structure/ }))[0])
    await waitFor(() => expect(c.textContent).toMatch(/x in seen_set/))
  })
  it('algo: binary search finds 91 in 4 looks, BFS reaches G in 3 hops', async () => {
    const c = await visit('/concept/coding-patterns', /Interactive/)
    const lab = inLab(c)
    const labClick = async (n: string | RegExp) => fireEvent.click((await lab.findAllByRole('button', { name: n }))[0])
    const labNext = async (k: number) => { for (let i = 0; i < k; i++) await labClick(/next step/i) }
    await labClick('Find 91'); await labNext(5)
    await waitFor(() => expect(c.textContent).toMatch(/Found after 4 looks/))
    await labClick('BFS (graph)'); await labNext(9)
    await waitFor(() => expect(c.textContent).toMatch(/G is 3 hops from A/))
  })
  it('python-internals: mutable default is shared between calls', async () => {
    const c = await visit('/concept/python-internals', /Interactive/)
    stageNext(c, 2)
    await waitFor(() => expect(c.textContent).toMatch(/Second call: f\(2\)/))
    expect(c.textContent).toMatch(/the same list, now \[1, 2\]/)
  })
  it('request cycle: response travels back out in reverse order', async () => {
    const c = await visit('/concept/django-request-cycle', /Interactive/)
    stageNext(c, 4)
    await waitFor(() => expect(c.textContent).toMatch(/Response travels back out/))
    click(/A middleware short-circuits/); stageNext(c, 2)
    await waitFor(() => expect(c.textContent).toMatch(/B rejects the request/))
  })
  it('auth: JWT cannot be revoked like a session', async () => {
    const c = await visit('/concept/auth-sessions-jwt', /Interactive/)
    click(/JWT: signed, not looked up/); stageNext(c, 4)
    await waitFor(() => expect(c.textContent).toMatch(/The catch: revocation/))
    expect(c.textContent).toMatch(/Long-lived JWT/)
  })
  it('git, docker and ci/cd scenes step through', async () => {
    let c = await visit('/concept/git-workflow', /Interactive/)
    stageNext(c, 3)
    await waitFor(() => expect(c.textContent).toMatch(/Merge feature into main/))
    cleanup()
    c = await visit('/concept/docker-containers', /Interactive/)
    stageNext(c, 3)
    await waitFor(() => expect(c.textContent).toMatch(/REBUILT/))
    cleanup()
    c = await visit('/concept/ci-cd-deploy', /Interactive/)
    stageNext(c, 2)
    await waitFor(() => expect(c.textContent).toMatch(/A test fails/))
  })
})

describe('every track has working lessons', () => {
  const click = (name: RegExp | string) => fireEvent.click(pick(name))
  const next = (n: number) => { for (let i = 0; i < n; i++) click(/next step/i) }

  it('home lists all twelve tracks', async () => {
    const c = await visit('/', /Learn how it really works/)
    const bar = (c.querySelector('nav.trackbar') as HTMLElement).textContent ?? ''
    for (const t of ['Database engineering', 'Python and Django core', 'Behavioral and interview skills', 'Data structures and algorithms', 'Low-level design', 'Computer science fundamentals', 'Git, containers', 'Frontend engineering', 'Data engineering', 'DevOps and reliability', 'Machine learning engineering', 'Scaling and distributed systems']) {
      expect(bar).toContain(t)
    }
  })
  it('new lessons across tracks step through their animations', async () => {
    const cases: [string, number, RegExp][] = [
      ['/concept/drf-internals', 5, /Valid data: save\(\) creates the object/],
      ['/concept/django-testing', 5, /When the run ends/],
      ['/concept/http-networking-basics', 5, /Render and fetch more/],
      ['/concept/cloud-basics', 5, /AZ a fails again/],
      ['/concept/js-event-loop', 4, /Now take one task/],
      ['/concept/react-rendering', 4, /Why purity matters/],
      ['/concept/web-performance-a11y', 5, /CLS: reserve space/],
      ['/concept/sql-analytics', 4, /Now compare each person with their department/],
      ['/concept/data-pipelines', 4, /Upsert: same result/],
      ['/concept/spark-batch', 4, /Each action can recompute/],
      ['/concept/observability-slos', 5, /Each signal did a different job/],
      ['/concept/incident-management', 6, /Blameless postmortem/],
      ['/concept/infrastructure-as-code', 4, /Apply again: nothing to do/],
      ['/concept/ml-fundamentals', 4, /Judge only on held-out data/],
      ['/concept/ml-production', 4, /The fix|Fix: one code path/],
      ['/concept/ml-system-design', 5, /Serve and monitor/],
    ]
    for (const [path, steps, text] of cases) {
      const c = await visit(path, /Interactive/)
      stageNext(c, steps)
      await waitFor(() => expect(c.textContent).toMatch(text))
      cleanup()
    }
  })
  it('non-database lessons never show an SQL heading unless they have SQL', async () => {
    const c = await visit('/concept/infrastructure-as-code?s=code', /Try it in code/)
    expect(c.textContent).not.toMatch(/In SQL/)
  })
})

describe('data structures, low-level design and interview-skills lessons', () => {
  const NEW = ['arrays-hashing', 'stacks-queues', 'linked-lists', 'sorting-searching', 'trees-bst', 'graphs-traversal', 'heaps-priority-queues',
    'recursion-backtracking', 'dynamic-programming', 'oop-solid', 'design-patterns', 'lld-parking-lot', 'lld-lru-cache', 'lld-state-machine',
    'interview-loop-formats', 'coding-interview-method', 'js-utility-functions', 'ui-coding-components', 'frontend-system-design',
    'llm-system-design', 'os-processes-memory', 'concurrency-basics',
    'sd-interview-framework', 'back-of-envelope-estimation', 'latency-throughput-availability', 'cap-consistency-patterns', 'dns-cdn-reverse-proxy',
    'microservices-communication', 'design-news-feed', 'design-web-crawler', 'design-key-value-store', 'design-chat-system', 'design-notification-system',
    'design-autocomplete', 'design-file-storage', 'design-video-streaming', 'design-proximity-service', 'design-payment-system',
    'ml-generalization-regularization', 'ml-metrics-experimentation', 'recommender-system-design', 'css-layout-responsive', 'react-state-management']
  it.each(NEW)('/concept/%s renders, steps through and has code and questions', async (slug) => {
    const errors: string[] = []
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { const m = a.map(String).join(' '); if (!IGNORED.test(m)) errors.push(m) })
    try {
      const c = await visit(`/concept/${slug}?s=watch`, /Interactive/)
      await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
      const rail = () => [...c.querySelectorAll<HTMLButtonElement>('.stage-rail button')]
      const n = rail().length
      expect(n).toBeGreaterThanOrEqual(6)
      const seen = new Set<string>()
      for (let i = 0; i < n; i++) {
        fireEvent.click(rail()[i])
        const skip = c.querySelector<HTMLButtonElement>('.linkish')
        if (skip) fireEvent.click(skip)
        await waitFor(() => expect(c.querySelector('.stage-text h4')?.textContent?.length ?? 0).toBeGreaterThan(3))
        seen.add(c.querySelector('.stage-text h4')!.textContent!)
      }
      expect(seen.size).toBe(n)
      // the rest of the lesson is on its own steps: questions on "Check yourself", sources on "Finish"
      const stepTo = async (label: RegExp, text: RegExp) => {
        fireEvent.click(within(c.querySelector('nav.lesson-steps') as HTMLElement).getByRole('button', { name: label }))
        await waitFor(() => expect(c.textContent).toMatch(text))
      }
      await stepTo(/Check yourself/, /interview questions/i)
      await stepTo(/Finish/, /Read & refer/)
      expect(errors).toEqual([])
    } finally { spy.mockRestore() }
  })
})

describe('stage lessons: isometric step-through diagrams', () => {
  const STAGE = ['request-path', 'scaling-stateless', 'load-balancing', 'caching-at-scale', 'consistent-hashing', 'message-queues',
    'rate-limiting', 'timeouts-retries', 'consensus-leader-election', 'design-url-shortener',
    'memory-and-pointers', 'divide-and-conquer',
    'arrays', 'dynamic-arrays', 'in-place-two-pointers', 'sliding-window-strings', 'prefix-sums', 'maximum-subarray',
    'merge-intervals', 'pattern-matching', 'kmp-search', 'matrices-2d',
    'singly-linked-lists', 'doubly-linked-lists', 'fast-slow-pointers', 'reversing-a-list', 'merge-sorted-lists', 'lru-cache-linked-list',
    'stacks', 'balanced-brackets', 'queues', 'circular-buffer', 'deques', 'monotonic-stack', 'monotonic-queue',
    'hash-tables', 'collision-handling', 'resizing-rehashing', 'sets-and-maps', 'bloom-filters',
    'binary-trees', 'tree-traversals', 'lowest-common-ancestor', 'binary-search-trees', 'bst-deletion', 'balanced-trees', 'tries', 'segment-trees',
    'binary-heaps', 'building-a-heap', 'priority-queues', 'top-k', 'median-of-a-stream', 'heap-sort',
    'graph-representation', 'breadth-first-search', 'depth-first-search', 'connected-components', 'cycle-detection', 'topological-sort',
    'strongly-connected-components', 'shortest-paths', 'bellman-ford', 'floyd-warshall', 'union-find', 'minimum-spanning-trees', 'prims-algorithm',
    'binary-search', 'binary-search-on-the-answer', 'simple-sorts', 'merge-sort', 'quick-sort', 'quickselect', 'counting-radix-sort', 'stability-and-sorting-limits',
    'interval-scheduling', 'huffman-coding', 'when-greedy-fails',
    'subsets-and-combinations', 'permutations', 'n-queens', 'maze-solving',
    'memoization', 'tabulation', 'grid-paths', 'knapsack', 'coin-change', 'longest-increasing-subsequence', 'longest-common-subsequence', 'edit-distance',
    'bits-and-masks', 'bit-tricks', 'bitsets', 'p-vs-np']
  const rail = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('.stage-rail button')]
  const heading = (c: HTMLElement) => c.querySelector('.stage-text h4')?.textContent ?? ''

  it.each(STAGE)('%s: every step renders a diagram, text and no errors', async (slug) => {
    const errors: string[] = []
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { const m = a.map(String).join(' '); if (!IGNORED.test(m)) errors.push(m) })
    try {
      const c = await visit(`/concept/${slug}`, /Interactive/)
      await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
      const steps = rail(c)
      expect(steps.length).toBeGreaterThanOrEqual(8)
      const seen = new Set<string>()
      for (let i = 0; i < steps.length; i++) {
        fireEvent.click(rail(c)[i])
        const skip = c.querySelector<HTMLButtonElement>('.linkish')
        if (skip) fireEvent.click(skip)
        await waitFor(() => expect(heading(c).length).toBeGreaterThan(3))
        seen.add(heading(c))
        // a networking scene draws its diagram in the blueprint panel instead of the usual canvas
        expect(c.querySelector('.stage-canvas svg, .net-panel svg'), `step ${i + 1} has no diagram`).not.toBeNull()
        expect(c.querySelectorAll('.stage-canvas svg .node:not(.gone), .net-panel svg .net-node:not(.gone), .stage-canvas svg .arch-card:not(.gone)').length, `step ${i + 1} shows no nodes`).toBeGreaterThan(0)
        expect(c.querySelector('.stage-hud .hud'), `step ${i + 1} has no HUD`).not.toBeNull()
        expect(c.querySelector('.stage-text p:not(.stage-step)'), `step ${i + 1} has no explanation`).not.toBeNull()
        expect(c.querySelector('[role=alert]')).toBeNull()
      }
      expect(seen.size, 'every step should have its own title').toBe(steps.length)
      expect(errors).toEqual([])
    } finally { spy.mockRestore() }
  })

  const FORMER_WIDGETS = ['er-modelling', 'keys', 'normalization', 'denormalization', 'data-types', 'constraints', 'sql-vs-nosql', 'explain',
    'indexing', 'consistency', 'drf-api', 'web-security', 'system-design', 'big-o-structures', 'coding-patterns']
  it.each(FORMER_WIDGETS)('%s: stepped through, with its old widget kept as a lab', async (slug) => {
    const errors: string[] = []
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { const m = a.map(String).join(' '); if (!IGNORED.test(m)) errors.push(m) })
    try {
      const c = await visit(`/concept/${slug}`, /Interactive/)
      await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
      expect(c.querySelector('details.lab'), 'the old widget should remain as a lab').not.toBeNull()
      const steps = rail(c)
      expect(steps.length).toBeGreaterThanOrEqual(6)
      const seen = new Set<string>()
      for (let i = 0; i < steps.length; i++) {
        fireEvent.click(rail(c)[i])
        const skip = c.querySelector<HTMLButtonElement>('.linkish')
        if (skip) fireEvent.click(skip)
        await waitFor(() => expect(heading(c).length).toBeGreaterThan(3))
        seen.add(heading(c))
        expect(c.querySelector('.stage-text p:not(.stage-step)'), `step ${i + 1} has no explanation`).not.toBeNull()
        if (c.querySelector('.stage-canvas svg')) expect(c.querySelectorAll('.stage-canvas svg .node:not(.gone), .net-panel svg .net-node:not(.gone), .stage-canvas svg .arch-card:not(.gone)').length, `step ${i + 1} shows no nodes`).toBeGreaterThan(0)
      }
      expect(seen.size, 'every step should have its own title').toBe(steps.length)
      expect(errors).toEqual([])
    } finally { spy.mockRestore() }
  })

  it('Next and Back move one step, the last step cannot go further', async () => {
    const c = await visit('/concept/load-balancing', /Interactive/)
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
    const first = heading(c)
    const nextBtn = () => [...c.querySelectorAll<HTMLButtonElement>('.stage-nav button')].find((b) => /Next|End of lesson/.test(b.textContent ?? ''))!
    const backBtn = () => [...c.querySelectorAll<HTMLButtonElement>('.stage-nav button')].find((b) => /Back/.test(b.textContent ?? ''))!
    expect(backBtn().disabled).toBe(true)
    fireEvent.click(nextBtn())
    expect(heading(c)).not.toBe(first)
    fireEvent.click(backBtn())
    expect(heading(c)).toBe(first)
    const n = rail(c).length
    for (let i = 0; i < n + 3; i++) if (!nextBtn().disabled) fireEvent.click(nextBtn())
    expect(nextBtn().disabled).toBe(true)
    expect(nextBtn().textContent).toMatch(/End of lesson/)
  })

  it('arrow keys step, R replays and Space plays or pauses', async () => {
    const c = await visit('/concept/rate-limiting', /Interactive/)
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
    const stage = c.querySelector('.stage') as HTMLElement
    const first = heading(c)
    fireEvent.keyDown(stage, { key: 'ArrowRight' })
    expect(heading(c)).not.toBe(first)
    fireEvent.keyDown(stage, { key: 'ArrowLeft' })
    expect(heading(c)).toBe(first)
    const play = c.querySelector<HTMLButtonElement>('.player-main')!
    expect(play.getAttribute('aria-pressed')).toBe('false')
    fireEvent.keyDown(stage, { key: ' ' })
    expect(play.getAttribute('aria-pressed')).toBe('true')
    fireEvent.keyDown(stage, { key: ' ' })
    expect(play.getAttribute('aria-pressed')).toBe('false')
    fireEvent.keyDown(stage, { key: 'r' })
    expect(play.getAttribute('aria-pressed')).toBe('false')
  })

  it('the shared player: speed is remembered, the track seeks, reset goes to step 1, play moves on by itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const c = await visit('/concept/rate-limiting', /Interactive/)
      await waitFor(() => expect(c.querySelector('.player')).not.toBeNull())
      const first = heading(c)
      const speed = c.querySelector<HTMLSelectElement>('.player-speed select')!
      expect([...speed.options].map((o) => o.value)).toEqual(['0.5', '1', '1.5', '2'])
      fireEvent.change(speed, { target: { value: '2' } })
      expect(localStorage.getItem('intervio.player.speed')).toBe('2')
      const dots = c.querySelectorAll<HTMLButtonElement>('.player-dot')
      expect(dots.length).toBe(rail(c).length)
      fireEvent.click(dots[2])
      expect(c.querySelector('.player-dot.cur')).toBe(dots[2])
      fireEvent.click(c.querySelector<HTMLButtonElement>('.player-btns button')!)
      expect(heading(c)).toBe(first)
      fireEvent.click(c.querySelector('.player-main')!)
      expect(c.querySelector('.player-main')!.getAttribute('aria-pressed')).toBe('true')
      await act(async () => { await vi.advanceTimersByTimeAsync(12000) })
      expect(heading(c)).not.toBe(first)
    } finally { vi.useRealTimers() }
  })

  it('a DSA lesson shows a complexity card; a lesson with no standard cost shows none', async () => {
    const c = await visit('/concept/merge-sort', /Interactive/)
    await waitFor(() => expect(c.querySelector('.insight.cx')).not.toBeNull())
    expect(c.querySelector('.insight.cx')!.textContent).toMatch(/O\(n log n\)/)
    expect(c.querySelector('.insight.cx')!.textContent).toMatch(/O\(n\)/)
    cleanup()
    const d = await visit('/concept/acid', /Interactive/)
    await waitFor(() => expect(d.querySelector('.insight.look')).not.toBeNull())
    expect(d.querySelector('.insight.cx')).toBeNull()
  })

  it('what to look at follows the step and is not shown until a predict question is answered', async () => {
    const c = await visit('/concept/django-request-cycle', /Interactive/)
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => /short-circuits/.test(b.textContent ?? ''))!)
    const lookText = () => c.querySelector('.insight.look')!.textContent ?? ''
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(lookText()).toMatch(/Answer the question first/)
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Skip, just show me/.test(b.textContent ?? ''))!)
    const first = lookText()
    expect(first).toMatch(/MIDDLEWARE setting/)
    fireEvent.click(rail(c)[2])
    expect(lookText()).not.toBe(first)
    expect(lookText()).toMatch(/B finds no token/)
  })

  it('architecture diagrams: the pipeline stops at the failing stage and the later stages are dimmed', async () => {
    const c = await visit('/concept/ci-cd-deploy', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    expect(c.querySelectorAll('.arch-card').length).toBe(6)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('[data-node="tests"]')!.classList.contains('as-hot')).toBe(true)
    expect(c.querySelector('[data-node="deploy"]')!.classList.contains('as-dim')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('[data-node="tests"]')!.classList.contains('as-hot')).toBe(false)
    expect(c.querySelector('[data-node="prod"]')!.classList.contains('as-ok')).toBe(true)
  })

  it('DRF: the request walks through authentication, permissions, serializer, ORM and database; the status-code scene asks before it explains', async () => {
    const c = await visit('/concept/drf-api', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    for (const id of ['client', 'auth', 'perms', 'view', 'ser', 'orm', 'db']) expect(c.querySelector(`[data-node="${id}"]`), id).not.toBeNull()
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('[data-node="ser"]')!.classList.contains('as-hot')).toBe(true)
    expect(c.querySelector('[data-node="db"]')!.classList.contains('as-dim')).toBe(true)
    fireEvent.click(rail(c)[2])   // the original predict question is still there
    expect(c.querySelector('.predict')).not.toBeNull()
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Skip, just show me/.test(b.textContent ?? ''))!)
    expect(c.querySelector('[data-node="view"]')!.classList.contains('as-hot')).toBe(true)
    // the second scene: an anonymous request is stopped by permissions, and you must predict 401 or 403 first
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => /status code/.test(b.textContent ?? ''))!)
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.insight.look')!.textContent).toMatch(/Answer the question first/)
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.predict .opt')].find((b) => /403 Forbidden/.test(b.textContent ?? ''))!)
    await waitFor(() => expect(c.textContent).toMatch(/Correct\./))
    expect(c.querySelector('[data-node="perms"]')!.classList.contains('as-hot')).toBe(true)
    expect(c.querySelector('[data-node="view"]')!.classList.contains('as-dim')).toBe(true)
  })

  it('auth: the session is deleted on logout, the JWT scene signs and verifies, and the refresh scene asks what to do with an expired access token', async () => {
    const c = await visit('/concept/auth-sessions-jwt', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    expect(c.querySelector('[data-node="cookie"]')!.classList.contains('gone')).toBe(true)   // the cookie does not exist before the server sends it
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('[data-node="cookie"]')!.classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('[data-node="store"]')!.classList.contains('as-hot')).toBe(true)
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    fireEvent.click(tab(/JWT/))
    expect(c.querySelector('.predict')).not.toBeNull()   // the original predict question on the first JWT step is kept
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Skip, just show me/.test(b.textContent ?? ''))!)
    expect(c.querySelector('[data-node="key"]')!.classList.contains('as-live')).toBe(true)
    fireEvent.click(tab(/refresh tokens/))
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.predict .opt')].find((b) => /refresh endpoint/.test(b.textContent ?? ''))!)
    await waitFor(() => expect(c.textContent).toMatch(/Correct\./))
    expect(c.querySelector('[data-node="api"]')!.classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[7])
    expect(c.querySelector('[data-node="logout"]')!.classList.contains('as-live')).toBe(true)
  })

  it('celery: the commit race fails the worker, on_commit fixes it, and the task-life scene retries then asks about a crashed worker', async () => {
    const c = await visit('/concept/celery-async', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    for (const id of ['web', 'q', 'w', 'db']) expect(c.querySelector(`[data-node="${id}"]`), id).not.toBeNull()
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('[data-node="w"]')!.classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('[data-node="w"]')!.classList.contains('as-hot')).toBe(false)
    expect(c.querySelector('[data-node="db"]')!.textContent).toMatch(/committed/)
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => /life of a task/.test(b.textContent ?? ''))!)
    expect(c.querySelector('[data-node="result"]')!.classList.contains('as-dim')).toBe(true)   // no result backend unless you configure one
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('[data-node="worker"]')!.textContent).toMatch(/retry\(\)/)
    fireEvent.click(rail(c)[6])
    expect(c.querySelector('[data-node="result"]')!.classList.contains('as-live')).toBe(true)
    fireEvent.click(rail(c)[8])
    expect(c.querySelector('.predict')).not.toBeNull()
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.predict .opt')].find((b) => /lost, because it was acknowledged/.test(b.textContent ?? ''))!)
    await waitFor(() => expect(c.textContent).toMatch(/Correct\./))
    expect(c.querySelector('[data-node="worker"]')!.classList.contains('as-hot')).toBe(true)
  })

  it('DRF internals: the serializer stops a bad body, the router resolves a URL to an action, and a list never runs the object check', async () => {
    const c = await visit('/concept/drf-internals', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Skip, just show me/.test(b.textContent ?? ''))!)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('[data-node="ser"]')!.classList.contains('as-hot')).toBe(true)
    expect(c.querySelector('[data-node="db"]')!.classList.contains('as-dim')).toBe(true)
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    fireEvent.click(tab(/Router/))
    expect(c.querySelector('[data-node="det"]')!.classList.contains('gone')).toBe(true)   // the detail route does not exist before step 3
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('[data-node="det"]')!.classList.contains('gone')).toBe(false)
    expect(c.querySelector('[data-node="vs"]')!.textContent).toMatch(/retrieve\(pk=7\)/)
    fireEvent.click(tab(/Permissions/))
    expect(c.querySelector('.predict')).not.toBeNull()   // the original predict question is kept
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.predict .opt')].find((b) => /Every order/.test(b.textContent ?? ''))!)
    await waitFor(() => expect(c.textContent).toMatch(/Correct\./))
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('[data-node="n5"]')!.classList.contains('as-dim')).toBe(true)   // list(): the object check never runs
    expect(c.querySelector('[data-node="n6"]')!.classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('[data-node="n6"]')!.classList.contains('as-hot')).toBe(false)
  })

  it('replication: lag shows on the replica, a failover promotes a replica, and a failed replica leaves the rotation', async () => {
    const c = await visit('/concept/replication', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('r1').classList.contains('gone')).toBe(true)       // one database at first
    fireEvent.click(rail(c)[3])
    expect(node('r1').textContent).toMatch(/2 s behind/)
    expect(c.querySelector('.hud')!.parentElement!.textContent).not.toMatch(/Stale reads/)   // the predict step does not state its own answer
    fireEvent.click(rail(c)[5])
    expect(node('p').classList.contains('as-down')).toBe(true)
    fireEvent.click(rail(c)[6])
    expect(node('r1').textContent).toMatch(/Primary/)              // replica 1 was promoted
    expect(node('r2').classList.contains('gone')).toBe(false)
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    fireEvent.click(tab(/replica fails/i))
    fireEvent.click(rail(c)[1])
    expect(node('r2').classList.contains('as-down')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('r1').classList.contains('as-hot')).toBe(true)     // the other replica carries all the reads
    expect(node('r2').classList.contains('as-down')).toBe(true)
  })

  it('consistency: strong waits for the replica, eventual shows a stale read, and the practice scene shows a stale cache', async () => {
    const c = await visit('/concept/consistency', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    fireEvent.click(tab(/^Strong/))
    fireEvent.click(rail(c)[3])
    expect(node('rep').textContent).toMatch(/balance = 80/)        // the replica has it before Alice is told
    expect(node('alice').textContent).toMatch(/told: saved/)
    fireEvent.click(rail(c)[5])
    expect(node('rep').classList.contains('as-down')).toBe(true)   // the price: a down copy blocks the write
    expect(node('p').classList.contains('as-hot')).toBe(true)
    fireEvent.click(tab(/^Eventual/))
    fireEvent.click(rail(c)[3])
    expect(node('rep').textContent).toMatch(/100 \(old\)/)
    expect(node('bob').classList.contains('as-hot')).toBe(true)    // a stale read
    fireEvent.click(rail(c)[5])
    expect(node('bob').textContent).toMatch(/sees 80/)             // once the copy arrives, the copies agree
    fireEvent.click(rail(c)[6])
    expect(node('rep').classList.contains('as-down')).toBe(true)   // the benefit: a write still works with a copy down
    expect(node('alice').textContent).toMatch(/told: saved/)
    fireEvent.click(tab(/cache and replicas/))
    fireEvent.click(rail(c)[1])
    expect(node('cache').classList.contains('as-hot')).toBe(true)
    expect(node('rep').classList.contains('gone')).toBe(true)      // the replica only joins at the read-your-writes step
    fireEvent.click(rail(c)[4])
    expect(node('rep').classList.contains('gone')).toBe(false)
  })

  it('sharding: the router splits one database into shards, resharding adds a fourth, and a skewed key makes a hot shard', async () => {
    const c = await visit('/concept/sharding', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    expect(node('s0').classList.contains('gone')).toBe(false)      // one database to begin with
    expect(node('router').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('s0').classList.contains('gone')).toBe(true)       // replaced by the router and three shards
    expect(node('router').classList.contains('gone')).toBe(false)
    expect(node('s2').textContent).toMatch(/33% of writes/)
    fireEvent.click(rail(c)[3])
    expect(node('router').textContent).toMatch(/shard by country/)
    expect(c.querySelector('.hud')!.parentElement!.textContent).not.toMatch(/Biggest shard/)   // the predict step does not state its own answer
    fireEvent.click(rail(c)[4])
    expect(node('s3').textContent).toMatch(/scans its slice/)      // scatter-gather: every shard is asked
    fireEvent.click(rail(c)[5])
    expect(node('s4').classList.contains('gone')).toBe(false)
    expect(node('s1').textContent).toMatch(/most rows move/)
    fireEvent.click(tab(/hot shard/i))
    fireEvent.click(rail(c)[2])
    expect(node('s1').classList.contains('as-hot')).toBe(true)     // the hot shard
    expect(node('s2').classList.contains('as-hot')).toBe(false)
    expect(node('s2').textContent).toMatch(/idle/)
    fireEvent.click(rail(c)[3])
    expect(node('s1').classList.contains('as-hot')).toBe(false)    // a better key spreads the load
  })

  it('read replicas: writes go to the primary, reads to the replicas, a lagging replica serves a stale read, a recent writer reads the primary', async () => {
    const c = await visit('/concept/sd-read-replicas', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()                // drawn as an architecture diagram now
    expect(node('router').classList.contains('gone')).toBe(true)   // one primary at first
    fireEvent.click(rail(c)[1])
    expect(node('router').classList.contains('gone')).toBe(false)
    expect(node('primary').textContent).toMatch(/writes only/)
    expect(node('r1').textContent).toMatch(/serves reads/)
    fireEvent.click(rail(c)[3])
    expect(node('primary').textContent).toMatch(/committed: name = Anna/)
    expect(node('r1').textContent).toMatch(/still: name = Ann/)    // the replica is behind
    fireEvent.click(rail(c)[4])
    expect(node('r1').classList.contains('as-hot')).toBe(true)     // and serves the old name
    expect(node('app').textContent).toMatch(/sees the old name/)
    fireEvent.click(rail(c)[5])
    expect(node('primary').textContent).toMatch(/serves Ann briefly/)
    expect(node('r1').classList.contains('as-hot')).toBe(false)
    fireEvent.click(rail(c)[6])
    expect(node('r2').classList.contains('as-hot')).toBe(true)     // a long replica query is canceled
  })

  it('django caching: a hit skips the database, LocMem gives two workers two prices, and the patterns scene shows a stale cache and a failed write-through', async () => {
    const c = await visit('/concept/django-caching', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    expect(node('cache').classList.contains('gone')).toBe(true)    // no cache at first: every request pays for the query
    expect(node('db').classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('cache').textContent).toMatch(/hit: from memory/)
    expect(node('db').classList.contains('as-dim')).toBe(true)     // a hit never touches the database
    fireEvent.click(rail(c)[3])
    expect(node('view').classList.contains('gone')).toBe(true)     // two workers instead
    expect(node('w1').textContent).toMatch(/price = 10/)
    expect(node('w2').textContent).toMatch(/price = 12/)
    fireEvent.click(rail(c)[4])
    expect(node('view').classList.contains('gone')).toBe(false)
    expect(node('w1').classList.contains('gone')).toBe(true)
    expect(node('cache').textContent).toMatch(/deleted after commit/)
    fireEvent.click(tab(/Cache patterns/))
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.predict')).not.toBeNull()             // read-through: who runs the query?
    expect(node('db').classList.contains('as-dim')).toBe(true)     // and the canvas does not show the answer yet
    fireEvent.click(rail(c)[4])
    expect(node('cache').classList.contains('as-down')).toBe(true) // write-through fails when the cache is down
    fireEvent.click(rail(c)[5])
    expect(node('job').classList.contains('gone')).toBe(false)
    expect(node('cache').textContent).toMatch(/10 \(old\)/)         // the stale cache
  })

  it('message queues: the queue buffers a spike, a dead worker returns its job, a crash before the ack does not reveal the answer, and a poison message is parked', async () => {
    const c = await visit('/concept/message-queues', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('queue').classList.contains('gone')).toBe(true)    // no queue yet: the web server does the slow work itself
    expect(node('web').classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('queue').textContent).toMatch(/backlog: 320 jobs/) // a spike becomes a backlog
    expect(node('web').textContent).toMatch(/80 ms/)               // while the web server stays fast
    fireEvent.click(rail(c)[4])
    expect(node('w3').classList.contains('gone')).toBe(false)      // add workers to drain it
    fireEvent.click(rail(c)[5])
    expect(node('w2').classList.contains('as-down')).toBe(true)
    expect(node('queue').textContent).toMatch(/job 42 returned/)   // the unacknowledged job comes back
    fireEvent.click(rail(c)[7])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/Duplicate/)   // the predict step does not state its own answer
    expect(node('w1').textContent).not.toMatch(/skipped/)
    fireEvent.click(rail(c)[8])
    expect(node('w1').textContent).toMatch(/job 77 again: skipped/)
    fireEvent.click(rail(c)[9])
    expect(node('dlq').classList.contains('gone')).toBe(false)
    expect(node('dlq').textContent).toMatch(/parked after 5 tries/)
  })

  it('events: a task goes to one worker, an event fans out to every subscriber, one failing subscriber does not stop the rest, and the log lets a reader replay', async () => {
    const c = await visit('/concept/sd-event-streaming', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('bus').textContent).toMatch(/Job queue/)           // a task queue: one worker per job
    expect(node('billing').classList.contains('as-dim')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('bus').textContent).toMatch(/Event bus/)           // the same box is now an event bus
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('billing').textContent).not.toMatch(/charges the card/)   // the predict step does not show the fan-out yet
    fireEvent.click(rail(c)[2])
    expect(node('billing').textContent).toMatch(/charges the card/)
    expect(node('email').textContent).toMatch(/sends the receipt/) // every subscriber got a copy
    fireEvent.click(rail(c)[3])
    expect(node('stats').classList.contains('gone')).toBe(false)   // a new subscriber, no change to the producer
    fireEvent.click(rail(c)[4])
    expect(node('email').classList.contains('as-down')).toBe(true)
    expect(node('billing').textContent).toMatch(/done/)            // the others carry on
    expect(node('prod').textContent).toMatch(/not blocked/)
    fireEvent.click(rail(c)[6])
    expect(node('dlq').textContent).toMatch(/parked #99/)
    fireEvent.click(tab(/queue to a log/i))
    expect(node('q').classList.contains('gone')).toBe(false)       // a queue gives each message to one reader
    expect(node('rb').textContent).toMatch(/none left/)
    fireEvent.click(rail(c)[1])
    expect(node('q').classList.contains('gone')).toBe(true)
    expect(node('p0').textContent).toMatch(/e0, e1, e2/)
    fireEvent.click(rail(c)[5])
    expect(node('rb').textContent).toMatch(/reset to position 0/)  // replay
  })

  it('load balancing: traffic is shared by the balancer, a crashed server is taken out and brought back, and a standby takes over a dead balancer', async () => {
    const c = await visit('/concept/load-balancing', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(rail(c).length).toBe(13)
    expect(node('a0').textContent).toMatch(/CPU 96%/)               // one server takes everything
    expect(node('lb').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('a0').classList.contains('gone')).toBe(true)        // the single server card gives way to the pool
    expect(node('lb').classList.contains('gone')).toBe(false)
    expect(node('lb').textContent).toMatch(/one address/)
    fireEvent.click(rail(c)[2])
    expect(node('a').textContent).toMatch(/gets 1, 4, 7/)           // round robin: take turns
    expect(node('b').textContent).toMatch(/gets 2, 5, 8/)
    fireEvent.click(rail(c)[3])
    expect(node('a').classList.contains('as-hot')).toBe(true)       // heavy requests pile onto one server
    fireEvent.click(rail(c)[6])
    expect(node('c').classList.contains('as-down')).toBe(true)      // a failed server is taken out of rotation
    expect(node('lb').textContent).toMatch(/C removed from pool/)
    fireEvent.click(rail(c)[7])
    expect(node('c').classList.contains('as-down')).toBe(false)     // and it rejoins when its probe succeeds
    expect(node('c').textContent).toMatch(/rejoining/)
    fireEvent.click(rail(c)[8])
    expect(node('lb').classList.contains('as-down')).toBe(true)     // the balancer itself is a single point of failure
    expect(node('users').textContent).toMatch(/cannot connect/)
    expect(node('lb2').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[9])
    expect(node('lb2').textContent).toMatch(/took over the address/)
    expect(node('users').textContent).not.toMatch(/cannot connect/)
    fireEvent.click(rail(c)[10])
    expect(node('store').classList.contains('gone')).toBe(false)    // sessions live in a shared store
    expect(node('b').textContent).toMatch(/asks the store/)
    fireEvent.click(rail(c)[11])
    expect(node('static').textContent).toMatch(/serves \/static/)
  })

  it('acid (table view): the accounts table changes row by row, a crash loses money, rollback restores it, and the log and a second session appear later', async () => {
    const c = await visit('/concept/acid', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const rows = () => [...node('acc').querySelectorAll('.tbl-row')].map((r) => r.textContent)
    expect(c.querySelector('.net-node')).toBeNull()
    expect(rows()).toEqual(['Ana500', 'Bo200'])
    expect(node('wal').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('app').classList.contains('as-down')).toBe(true)            // the app crashed half-way
    expect(rows()).toEqual(['Ana400', 'Bo200'])                             // only the first update was applied
    expect(node('acc').querySelector('.tbl-row.op-update')?.textContent).toBe('Ana400')
    expect(node('acc').textContent).toMatch(/total \$600/)
    fireEvent.click(rail(c)[2])
    expect(rows()).toEqual(['Ana500', 'Bo200'])                             // rolled back
    expect(node('app').classList.contains('as-down')).toBe(false)
    fireEvent.click(rail(c)[3])
    expect(rows()).toEqual(['Ana400', 'Bo300'])                             // committed together
    expect(node('acc').querySelectorAll('.tbl-row.op-update').length).toBe(2)
    fireEvent.click(rail(c)[5])
    expect(node('wal').classList.contains('gone')).toBe(false)
    expect(node('disk').classList.contains('gone')).toBe(false)
    expect(node('other').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[6])
    expect(node('other').textContent).toMatch(/reads Ana 400/)              // isolation: another session still sees the committed value
  })

  it('django orm (table view): one query for the list, then a query per order, then a JOIN, then a second query on a different table', async () => {
    const c = await visit('/concept/django-orm', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('orders').querySelectorAll('.tbl-row').length).toBe(5)
    expect(node('items').classList.contains('gone')).toBe(true)
    expect(node('customers').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[1])
    expect(node('orders').querySelectorAll('.tbl-row.op-read').length).toBe(4)   // the one query reads the orders
    expect(node('orm').textContent).toMatch(/1 query: orders/)
    fireEvent.click(rail(c)[2])
    expect(node('customers').classList.contains('as-hot')).toBe(true)            // the customers table is hit again and again
    expect(node('orm').textContent).toMatch(/a query per order/)
    fireEvent.click(rail(c)[3])
    expect(node('orm').textContent).toMatch(/one JOIN/)
    expect(node('customers').textContent).toMatch(/joined in SQL/)
    fireEvent.click(rail(c)[4])
    expect(node('customers').classList.contains('gone')).toBe(true)              // many-to-many: another table, and 2 queries
    expect(node('items').classList.contains('gone')).toBe(false)
    expect(node('orm').textContent).toMatch(/2 queries total/)
  })

  it('asyncio (sequence view): each step is one exchange, a participant joins late, a question does not show its answer, an error is its own colour', async () => {
    const c = await visit('/concept/python-asyncio', /Interactive/)
    await waitFor(() => expect(c.querySelector('.seq-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const said = () => [...c.querySelectorAll('.seq-msg text')].map((t) => t.textContent).join(' ')
    expect(c.querySelector('.net-node')).toBeNull()
    expect(said()).toMatch(/asyncio\.run\(main\(\)\)/)
    expect(node('t1').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(said()).toMatch(/create_task/)
    expect(said()).not.toMatch(/asyncio\.run/)                                  // the first exchange is gone
    expect(c.querySelector('.stage-hud')?.textContent ?? '').not.toMatch(/~2 s/) // the answer to the question is not on screen
    expect(node('t1').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.seq-msg.pk-fail')).not.toBeNull()
    expect(node('t1').classList.contains('as-down')).toBe(true)                  // the failed task
    expect(c.querySelector('.stage-hud')?.textContent).toMatch(/~2 s/)
    expect(c.querySelector('.seq-life.down')).not.toBeNull()
    fireEvent.click(rail(c)[5])
    expect(node('thread').classList.contains('gone')).toBe(false)                // the worker thread joins for the blocking call
    expect(node('main').classList.contains('gone')).toBe(true)
    expect(node('loop').classList.contains('as-hot')).toBe(true)
  })

  it('vending machine (state diagram): the trail follows the current state, refusing a request is shown, and a state can be added', async () => {
    const c = await visit('/concept/lld-vending-machine', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const trail = () => [...c.querySelectorAll('.trail li.chip:not(.bad)')].map((e) => e.textContent)
    expect(c.querySelector('.trail')).not.toBeNull()
    expect(node('machine').classList.contains('gone')).toBe(false)               // the if-chain machine
    expect(node('idle').classList.contains('gone')).toBe(true)
    expect(trail()).toEqual([])
    fireEvent.click(rail(c)[1])
    expect(node('machine').classList.contains('gone')).toBe(true)
    expect(trail()).toEqual(['Idle'])
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(trail()).toEqual(['Idle', 'HasMoney'])
    expect(c.querySelector('.trail li.cur')?.textContent).toBe('HasMoney')
    fireEvent.click(rail(c)[4])
    expect(trail()).toEqual(['Idle', 'HasMoney', 'Idle'])                        // a refund goes back
    expect(c.querySelector('.trail li.bad')).toBeNull()
    expect(node('oos').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[5])
    expect(trail()).toEqual(['Idle', 'HasMoney', 'Idle', 'OutOfService'])
    expect(c.querySelector('.trail li.bad')?.textContent).toMatch(/rejects all actions/)   // the new state refuses the coin
  })

  it('data pipelines (pipeline view): a re-run duplicates rows without a key, batch and streaming lanes differ, and a failed quality gate skips the publish', async () => {
    const c = await visit('/concept/data-pipelines', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    const chips = () => [...c.querySelectorAll('.pipe li.chip')].map((e) => e.className.replace('chip ', ''))
    expect(c.querySelector('.net-node')).toBeNull()
    // scene 1: the same load twice
    expect(c.querySelector('.pipe')).not.toBeNull()
    expect(node('tbl').querySelectorAll('.tbl-row').length).toBe(2)
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('tbl').textContent).not.toMatch(/360/)               // the question has not been answered, so no duplicates on screen
    fireEvent.click(rail(c)[1])
    expect(chips()).toEqual(['st-retry', 'st-retry'])                // the same job runs again
    expect(node('tbl').querySelectorAll('.tbl-row').length).toBe(2)
    fireEvent.click(rail(c)[2])
    expect(node('tbl').querySelectorAll('.tbl-row').length).toBe(4)  // plain INSERT doubles the rows
    expect(node('tbl').textContent).toMatch(/revenue 360, not 180/)
    expect(chips()[1]).toBe('st-failed')
    fireEvent.click(rail(c)[3])
    expect(node('tbl').querySelectorAll('.tbl-row').length).toBe(2)  // upsert: same two rows
    expect(node('tbl').textContent).toMatch(/revenue stays 180/)
    // scene 2: batch versus streaming
    fireEvent.click(tab(/Batch versus streaming/))
    expect(node('n5').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('n5').querySelectorAll('.tbl-row').length).toBe(3)   // events appended to the topic
    fireEvent.click(rail(c)[2])
    expect(node('n5').querySelectorAll('.tbl-row.op-read').length).toBe(3)   // reading does not delete them
    expect(chips()).toEqual(['st-waiting', 'st-retry'])              // the consumer replays from offset 0
    // scene 3: a quality gate
    fireEvent.click(tab(/quality gate/i))
    expect(node('fin').querySelectorAll('.tbl-row').length).toBe(1)
    fireEvent.click(rail(c)[2])
    expect(chips()).toEqual(['st-done', 'st-done', 'st-failed', 'st-skipped'])   // the check fails and publish is skipped
    expect(node('fin').textContent).toMatch(/untouched/)
    expect(node('fin').querySelectorAll('.tbl-row').length).toBe(1)
    fireEvent.click(rail(c)[3])
    expect(chips()).toEqual(['st-retry', 'st-done', 'st-done', 'st-done'])        // fixed and run again
    expect(node('fin').querySelectorAll('.tbl-row').length).toBe(2)
  })

  it('class-based views (architecture): the form is unbound on GET, bound with errors on a bad POST, and the predict steps do not give the answer away', async () => {
    const c = await visit('/concept/django-class-based-views-forms', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('form').classList.contains('gone')).toBe(true)       // no form yet at as_view()
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/405|not allowed/i)
    fireEvent.click(rail(c)[2])
    expect(node('form').textContent).toMatch(/unbound/)
    fireEvent.click(rail(c)[3])
    expect(node('form').textContent).toMatch(/errors/)
    expect(node('db').classList.contains('gone')).toBe(true)         // a bad POST saves nothing
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('db').textContent).toMatch(/1 row saved/)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/redirect/i)
    fireEvent.click(rail(c)[5])
    expect(node('guard').classList.contains('gone')).toBe(false)
    expect(node('guard').textContent).toMatch(/login required/)
  })

  it('async Django (architecture): one thread pool turns into an event loop, gather is not spoiled, and a blocking call stalls the loop', async () => {
    const c = await visit('/concept/django-async-asgi', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('loop').textContent).toMatch(/Thread pool/)
    fireEvent.click(rail(c)[1])
    expect(node('loop').textContent).toMatch(/Event loop/)           // the same card changes meaning
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/~200 ms, not 400/)
    expect(node('api1').textContent).toMatch(/waiting 200 ms/)
    expect(node('api2').textContent).toMatch(/waiting 200 ms/)
    fireEvent.click(rail(c)[3])
    expect(node('mw').textContent).toMatch(/thread hop/)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('db').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[5])
    expect(node('blk').textContent).toMatch(/holds the loop/)
    expect(node('loop').textContent).toMatch(/stuck/)
  })

  it('signals and on_commit (architecture): the naive receiver races the commit, a rollback leaves a stray task, on_commit waits', async () => {
    const c = await visit('/concept/django-signals-transactions', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('db').querySelectorAll('.tbl-row').length).toBe(1)
    expect(node('db').textContent).toMatch(/txn open/)
    expect(node('queue').classList.contains('gone')).toBe(true)      // no task before the receiver queues one
    fireEvent.click(rail(c)[1])
    expect(node('queue').textContent).toMatch(/task waiting/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/not committed|uncommitted|txn open/i)   // why the worker finds nothing is the question
    expect(node('worker').textContent).toMatch(/not found/)
    fireEvent.click(rail(c)[3])
    expect(node('db').querySelector('.tbl-row.op-delete')).not.toBeNull()
    expect(node('queue').textContent).toMatch(/cannot take it back/)
    fireEvent.click(rail(c)[4])
    expect(node('db').textContent).toMatch(/committed/)
    expect(node('queue').textContent).toMatch(/after commit/)
    fireEvent.click(rail(c)[5])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/TransactionManagementError|broken/i)
    fireEvent.click(rail(c)[6])
    expect(node('rcv').textContent).toMatch(/hidden listener/)
  })

  it('production settings (architecture): runserver becomes Gunicorn, nginx joins at HTTPS, static files go around Django', async () => {
    const c = await visit('/concept/django-deployment-settings', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('app').textContent).toMatch(/runserver/)
    expect(node('nginx').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('app').textContent).toMatch(/Gunicorn/)
    expect(node('env').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[2])
    expect(node('nginx').textContent).toMatch(/terminates HTTPS/)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/forge|only when your own/i)
    fireEvent.click(rail(c)[4])
    expect(node('static').textContent).toMatch(/served by nginx/)
    fireEvent.click(rail(c)[6])
    expect(node('app').textContent).toMatch(/0 warnings/)
  })

  it('cloud basics (architecture): one zone holds everything, then two zones survive a failure, and a role replaces the stored key', async () => {
    const c = await visit('/concept/cloud-basics', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/failover only|read traffic/i)
    expect(node('appa').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('appa').textContent).toMatch(/the only app/)
    fireEvent.click(rail(c)[2])
    expect(node('aza').textContent).toMatch(/AZ a is down/)
    fireEvent.click(rail(c)[3])
    expect(node('stby').classList.contains('gone')).toBe(false)
    expect(node('db').textContent).toMatch(/DB primary/)
    fireEvent.click(rail(c)[4])
    expect(node('appb').textContent).toMatch(/takes all traffic/)
    expect(node('stby').textContent).toMatch(/promoted/)
    fireEvent.click(tab(/Least privilege/))
    expect(node('key').classList.contains('gone')).toBe(false)
    expect(node('role').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('role').textContent).toMatch(/short-lived/)
    expect(node('key').textContent).toMatch(/delete it/)
    fireEvent.click(rail(c)[3])
    expect(node('mfa').textContent).toMatch(/MFA required/)
  })

  it('frontend system design (architecture): a posts table, a cache that appears at step 3, a windowing question without the answer, a cursor', async () => {
    const c = await visit('/concept/frontend-system-design', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('db').querySelectorAll('.tbl-row').length).toBe(4)
    expect(node('cache').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('db').querySelectorAll('.tbl-row.op-read').length).toBe(4)
    fireEvent.click(rail(c)[2])
    expect(node('cache').textContent).toMatch(/stale/)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/about 20|12 plus/i)
    fireEvent.click(rail(c)[4])
    expect(node('db').querySelectorAll('.tbl-row').length).toBe(4)
    expect(node('db').querySelector('.tbl-row.op-insert')).not.toBeNull()
    expect(node('browser').textContent).toMatch(/after=p_9731/)
    fireEvent.click(rail(c)[6])
    expect(node('rt').textContent).toMatch(/SSE/)
  })

  it('ML in production (architecture): skew keeps the question open, drift shows a monitor table, a rollout ends on the previous version', async () => {
    const c = await visit('/concept/ml-production', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const tab = (re: RegExp) => [...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => re.test(b.textContent ?? ''))!
    expect(c.querySelector('.net-node')).toBeNull()
    // scene 1: training-serving skew
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/skew/i)
    expect(node('sf').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('sf').textContent).toMatch(/240/)
    fireEvent.click(rail(c)[2])
    expect(node('md').textContent).toMatch(/no error, no alert/)
    fireEvent.click(rail(c)[3])
    expect(node('lg').classList.contains('gone')).toBe(false)
    // scene 2: drift
    fireEvent.click(tab(/Drift/))
    expect(node('mon').querySelectorAll('.tbl-row').length).toBe(3)
    expect(node('mon').querySelectorAll('.tbl-row.op-update').length).toBe(0)
    fireEvent.click(rail(c)[1])
    expect(node('mon').querySelectorAll('.tbl-row.op-update').length).toBe(2)   // amounts and mobile share moved, recall is not known yet
    expect(node('mon').textContent).toMatch(/unknown/)
    // scene 3: rollout
    fireEvent.click(tab(/Shadow, canary/))
    expect(node('cmp').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('cmp').querySelectorAll('.tbl-row').length).toBe(3)
    fireEvent.click(rail(c)[3])
    expect(node('n3').textContent).toMatch(/serves again/)
  })

  it('LLM system design (architecture): the index table, a chunk that loses context and then regains it, guardrails and evals appear in order', async () => {
    const c = await visit('/concept/llm-system-design', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('vdb').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('vdb').querySelectorAll('.tbl-row').length).toBe(4)
    expect(node('vdb').querySelectorAll('.tbl-row.op-read').length).toBe(1)
    fireEvent.click(rail(c)[3])
    expect(node('vdb').textContent).toMatch(/chunk lost its context/)
    fireEvent.click(rail(c)[4])
    expect(node('vdb').querySelector('.tbl-row.op-update')).not.toBeNull()
    expect(node('vdb').textContent).toMatch(/ACME/)
    expect(node('guard').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[5])
    expect(node('guard').textContent).toMatch(/filter and validate/)
    expect(node('eval').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[7])
    expect(node('eval').textContent).toMatch(/measures changes/)
  })

  it('recommender (architecture): a three-stage funnel, a collaborative-filtering question without the answer, and a feedback loop at the end', async () => {
    const c = await visit('/concept/recommender-system-design', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('cg').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('cg').textContent).toMatch(/millions to hundreds/)
    expect(node('feed').textContent).toMatch(/10 to 50/)
    expect(node('log').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/video 7|recommends it/i)
    fireEvent.click(rail(c)[6])
    expect(node('rr').textContent).toMatch(/seen out/)
    fireEvent.click(rail(c)[7])
    expect(node('log').classList.contains('gone')).toBe(false)
    expect(node('score').textContent).toMatch(/retrained on logs/)
  })

  it('ER modelling (table view): tables appear as the model grows, the junction holds the pair facts, the key question is not answered', async () => {
    const c = await visit('/concept/er-modelling', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('cust').querySelectorAll('.tbl-row').length).toBe(2)
    expect(node('order').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('order').textContent).toMatch(/customer_id/i)
    fireEvent.click(rail(c)[2])
    expect(node('prod').classList.contains('gone')).toBe(false)
    expect(node('item').classList.contains('gone')).toBe(true)       // the junction is the answer to the M:N problem
    fireEvent.click(rail(c)[3])
    expect(node('item').querySelectorAll('.tbl-row').length).toBe(3)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('item').querySelectorAll('.tbl-row.op-read').length).toBe(3)
  })

  it('primary and foreign keys (table view): the delete does not reveal whether the column is indexed until the index step', async () => {
    const c = await visit('/concept/keys', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('users').textContent).toMatch(/PK/)
    expect(node('idx').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('orders').textContent).toMatch(/user_id/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('users').querySelector('.tbl-row.op-delete')).not.toBeNull()
    expect(node('idx').classList.contains('gone')).toBe(true)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/full scan/i)
    fireEvent.click(rail(c)[3])
    expect(node('idx').classList.contains('gone')).toBe(false)
    expect(node('orders').textContent).toMatch(/index lookup/)
  })

  it('normalization (table view): one wide table with an update that touches two rows, then four tables with each fact once', async () => {
    const c = await visit('/concept/normalization', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('wide').querySelectorAll('.tbl-row').length).toBe(4)
    expect(node('cust').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('wide').querySelectorAll('.tbl-row.op-update').length).toBe(2)
    expect(node('wide').textContent).not.toMatch(/Mumbai/)           // the contradiction is the question
    fireEvent.click(rail(c)[2])
    expect(node('wide').textContent).toMatch(/Mumbai/)
    fireEvent.click(rail(c)[5])
    expect(node('wide').classList.contains('gone')).toBe(true)
    expect(node('cust').classList.contains('gone')).toBe(false)
    expect(node('ord').querySelectorAll('.tbl-row').length).toBe(4)
    expect(node('line').textContent).toMatch(/unit_price/i)
  })

  it('denormalization (table view): a summary table appears, the refresh question has no answer on screen, a counter drifts', async () => {
    const c = await visit('/concept/denormalization', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('orders').querySelectorAll('.tbl-row').length).toBe(3)
    expect(node('sum').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('sum').querySelectorAll('.tbl-row').length).toBe(2)
    expect(node('app').textContent).toMatch(/365 rows/)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('job').textContent).toMatch(/nightly/)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/old total|without the refund/i)
    fireEvent.click(rail(c)[5])
    expect(node('posts').textContent).toMatch(/counter drifted/)
  })

  it('constraints (table view): a bad row gets in until the CHECK rejects it, and the duplicate payment is shown without the fix', async () => {
    const c = await visit('/concept/constraints', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('db').querySelectorAll('.tbl-row').length).toBe(2)
    expect(node('script').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('db').querySelectorAll('.tbl-row').length).toBe(3)
    expect(node('db').textContent).toMatch(/-5/)
    fireEvent.click(rail(c)[2])
    expect(node('db').querySelectorAll('.tbl-row').length).toBe(2)   // the same insert is now rejected
    expect(node('script').textContent).toMatch(/INSERT rejected/)
    expect(node('rule').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('pay').querySelectorAll('.tbl-row').length).toBe(2)
    expect(node('pay').textContent).not.toMatch(/UNIQUE/)
  })

  it('SQL vs NoSQL (table view): stores join one at a time, the document store shows varying shapes, the cheapest step is not named', async () => {
    const c = await visit('/concept/sql-vs-nosql', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('redis').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('redis').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('doc').querySelectorAll('.tbl-row').length).toBe(2)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/JSONB|GIN/)
    fireEvent.click(rail(c)[3])
    expect(node('col').textContent).toMatch(/reads few columns/)
  })

  it('star schema (table view): the dimensions surround one fact table, the grain and type questions stay open, type 2 shows at the recap', async () => {
    const c = await visit('/concept/data-star-schema', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(node('oltp').classList.contains('gone')).toBe(false)
    expect(node('fact').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('oltp').classList.contains('gone')).toBe(true)
    expect(node('dcust').querySelectorAll('.tbl-row').length).toBe(2)
    fireEvent.click(rail(c)[2])
    expect(node('fact').querySelectorAll('.tbl-row').length).toBe(3)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('fact').textContent).not.toMatch(/order_total/)
    fireEvent.click(rail(c)[7])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('dcust').querySelectorAll('.tbl-row').length).toBe(2)   // no second version of the row yet
    fireEvent.click(rail(c)[8])
    expect(node('dcust').querySelectorAll('.tbl-row').length).toBe(3)
    expect(node('dcust').querySelector('.tbl-row.op-insert')).not.toBeNull()
  })

  it('EXPLAIN (pipeline view): the strip follows query, planner and table; a seq scan reads everything, an index scan only two rows; ANALYZE does not delete anything', async () => {
    const c = await visit('/concept/explain', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.net-node')).toBeNull()
    expect(c.querySelector('.pipe')).not.toBeNull()
    expect(c.querySelectorAll('.pipe li.chip').length).toBe(3)
    fireEvent.click(rail(c)[1])
    expect(node('table').querySelectorAll('.tbl-row.op-read').length).toBe(4)
    expect(node('plan').textContent).toMatch(/Seq Scan/)
    fireEvent.click(rail(c)[2])
    expect(node('table').querySelectorAll('.tbl-row.op-read').length).toBe(2)
    expect(node('table').querySelectorAll('.tbl-row.op-dim').length).toBe(2)
    expect(node('idx').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('q').textContent).toMatch(/EXPLAIN ANALYZE DELETE/)
    expect(node('table').querySelector('.tbl-row.op-delete')).toBeNull()
  })

  it('OOP and SOLID (class cards): a God class is split, an interface appears, a new channel adds a class, and the predict step does not give the answer away', async () => {
    const c = await visit('/concept/oop-solid', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('svc').classList.contains('arch-class')).toBe(true)
    expect(node('svc').querySelectorAll('.cls-row').length).toBe(8)       // the God class: 3 fields and 5 methods
    expect(node('notif').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('notif').classList.contains('gone')).toBe(false)
    expect(node('svc').querySelectorAll('.cls-row.op-delete').length).toBe(3)    // the messaging code leaves
    expect(node('notif').querySelectorAll('.cls-row.op-insert').length).toBe(2)  // and arrives in its own class
    fireEvent.click(rail(c)[2])
    expect(node('notif').textContent).toMatch(/«interface»/)
    expect(node('email').classList.contains('gone')).toBe(false)
    expect(node('push').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('push').classList.contains('gone')).toBe(false)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/none of them|no existing class|does not change/i)
    fireEvent.click(rail(c)[5])
    expect(node('x').textContent).toMatch(/too wide/)
    expect(node('refund').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[6])
    expect(node('x').textContent).toMatch(/FakeNotifier/)
    expect(node('svc').textContent).toMatch(/notifier is injected/)
  })

  it('gradient descent (charts): the line moves toward the data as the loss falls, a tiny rate crawls, a huge rate blows up, and the predict steps keep their answers off the screen', async () => {
    const c = await visit('/concept/ml-gradient-descent', /Interactive/)
    await waitFor(() => expect(c.querySelector('.chart-svg')).not.toBeNull())
    const panel = (id: string) => c.querySelector(`[data-panel="${id}"]`)!
    expect(c.querySelectorAll('.chart-card').length).toBe(2)
    expect(c.querySelector('.arch-card')).toBeNull()
    expect(panel('loss').querySelector('.chart-empty')).not.toBeNull()            // no loss yet at the first step
    expect(panel('fit').querySelectorAll('.chart-dots circle').length).toBe(5)    // the five training examples
    expect(c.querySelector('.pipe')!.textContent).toMatch(/Training/)
    fireEvent.click(rail(c)[1])
    expect(panel('loss').textContent).toMatch(/loss 57/)
    expect(panel('fit').querySelectorAll('.chart-mark-line').length).toBe(6)      // the model line and one error bar per example
    fireEvent.click(rail(c)[2])
    expect(panel('loss').querySelector('.chart-title')!.textContent).toBe('One slice of the bowl')
    fireEvent.click(rail(c)[3])
    expect(panel('loss').textContent).toMatch(/slope -50/)
    fireEvent.click(rail(c)[4])
    expect(panel('loss').textContent).toMatch(/1\.94/)
    expect(panel('fit').textContent).toMatch(/w 2\.5, b 0\.7/)
    fireEvent.click(rail(c)[5])                                                     // predict: the symptom is on screen, the fix is not
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(panel('loss').textContent).toMatch(/about 35/)
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/0\.0001|warn/i)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/0\.0001|rate 0\.05/)
    fireEvent.click(rail(c)[6])
    expect(panel('loss').textContent).toMatch(/about 794/)
    expect(panel('loss').textContent).toMatch(/1e6/)                                // a log axis: the loss climbs by powers of ten
    fireEvent.click(rail(c)[7])                                                     // predict: the number of updates is not shown
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/per epoch\s*10/i)
    fireEvent.click(rail(c)[8])
    expect(panel('loss').querySelector('.chart-band')).not.toBeNull()
    expect(panel('fit').textContent).toMatch(/w 2, b 1/)
  })

  it('ML fundamentals (chart, matrix, pipeline): the gap opens on the held-out score, the matrix changes with the threshold, and the leaky scaler is red until the pipeline', async () => {
    const c = await visit('/concept/ml-fundamentals', /Interactive/)
    await waitFor(() => expect(c.querySelector('.chart-svg')).not.toBeNull())
    const panel = (id: string) => c.querySelector(`[data-panel="${id}"]`)!
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(panel('sc').textContent).toMatch(/train 100%/)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/overfit/i)
    fireEvent.click(rail(c)[1])
    expect(panel('sc').textContent).toMatch(/test 71%/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.stage-hud')!.textContent).toMatch(/29 points/)
    expect(panel('sc').textContent).toMatch(/too simple/)
    const scene = async (name: RegExp) => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => name.test(b.textContent ?? ''))!); await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull()) }
    await scene(/Precision/)
    await waitFor(() => expect(c.querySelector('[data-node="cm"]')).not.toBeNull())
    expect(c.querySelector('[data-node="cm"]')!.querySelectorAll('.tbl-row').length).toBe(2)
    expect(c.querySelector('[data-node="p"]')!.classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('[data-node="cm"]')!.textContent).toMatch(/TP = 51/)
    expect(c.querySelector('[data-node="rc"]')!.textContent).toMatch(/0\.85/)
    await scene(/leakage/i)
    await waitFor(() => expect(c.querySelector('[data-node="pl"]')).not.toBeNull())
    expect(c.querySelector('[data-node="sc"]')!.classList.contains('as-hot')).toBe(true)
    expect(c.querySelector('[data-node="pl"]')!.classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('[data-node="sc"]')!.classList.contains('as-hot')).toBe(false)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('[data-node="pl"]')!.classList.contains('gone')).toBe(false)
  })

  it('generalization and regularization (charts): the overfit gap, five fold scores, a leaked score, shrinking coefficients and one alpha chosen by cross-validation', async () => {
    const c = await visit('/concept/ml-generalization-regularization', /Interactive/)
    await waitFor(() => expect(c.querySelector('.chart-svg')).not.toBeNull())
    const panel = (id: string) => c.querySelector(`[data-panel="${id}"]`)!
    expect(c.querySelectorAll('.chart-card').length).toBe(2)
    expect(panel('sc').textContent).toMatch(/test 62%/)
    expect(c.querySelector('.pipe')!.textContent).toMatch(/Training/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(panel('b').querySelectorAll('.chart-dots circle').length).toBe(5)
    expect(panel('b').textContent).toMatch(/average 86%/)
    fireEvent.click(rail(c)[3])
    expect(panel('sc').textContent).toMatch(/leaked 95%/)
    expect(c.querySelector('.pipe .chip.st-failed')).not.toBeNull()
    fireEvent.click(rail(c)[4])
    expect(panel('sc').querySelectorAll('.chart-band').length).toBe(2)
    fireEvent.click(rail(c)[5])
    expect(panel('b').querySelector('.chart-title')!.textContent).toMatch(/Ridge/)
    fireEvent.click(rail(c)[6])
    expect(panel('b').querySelector('.chart-title')!.textContent).toMatch(/Lasso/)
    expect(panel('b').textContent).toMatch(/x4 is zero/)
    fireEvent.click(rail(c)[7])
    expect(panel('sc').querySelector('.chart-title')!.textContent).toMatch(/Validation error/)
    expect(panel('sc').textContent).toMatch(/best alpha 0\.25/)
    expect(panel('b').querySelector('.chart-title')!.textContent).toMatch(/once/)
    expect(c.querySelectorAll('.pipe .chip.st-done').length).toBeGreaterThan(3)
  })

  it('ML metrics and A/B tests (charts): the threshold line moves, precision and recall are a question first, the ROC curve replaces the scores, and the peeking answer only appears after the question', async () => {
    const c = await visit('/concept/ml-metrics-experimentation', /Interactive/)
    await waitFor(() => expect(c.querySelector('.chart-svg')).not.toBeNull())
    const panel = (id: string) => c.querySelector(`[data-panel="${id}"]`)!
    const hud = () => c.querySelector('.stage-hud')?.textContent ?? ''
    expect(panel('a').textContent).toMatch(/flag nothing/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(hud()).toMatch(/85/)
    expect(hud()).not.toMatch(/75%|15%/)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/75%/)
    fireEvent.click(rail(c)[3])
    expect(hud()).toMatch(/75%/)
    expect(panel('b').textContent).toMatch(/75%/)
    fireEvent.click(rail(c)[4])
    expect(panel('a').querySelector('.chart-title')!.textContent).toBe('ROC curve')
    fireEvent.click(rail(c)[6])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(hud()).not.toMatch(/20-26|26%/)
    expect(panel('b').textContent).not.toMatch(/with peeking/)
    expect(panel('b').textContent).toMatch(/stop here\?/)
    fireEvent.click(rail(c)[7])
    expect(hud()).toMatch(/20-26/)
    expect(panel('b').textContent).toMatch(/with peeking/)
    expect(panel('a').textContent).toMatch(/n = 10,000/)
  })

  it('isolation (sequence): the second read is a question first, a snapshot keeps A at 100, and the answer is not on screen before you predict', async () => {
    const c = await visit('/concept/isolation', /Interactive/)
    await waitFor(() => expect(c.querySelector('.seq-svg')).not.toBeNull())
    const msgs = () => c.querySelectorAll('.seq-msg').length
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(msgs()).toBe(0)
    expect(node('snap').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(msgs()).toBe(2)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(msgs()).toBe(1)                                                       // the question, not the reply
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/second read/i)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.stage-hud')!.textContent).toMatch(/second read\s*150/i)
    fireEvent.click(rail(c)[5])
    expect(node('snap').classList.contains('gone')).toBe(false)
    expect(msgs()).toBe(3)
  })

  it('locks and MVCC (sequence): both buyers read 1, both write, a row lock makes B wait, and a deadlock is two opposite waits', async () => {
    const c = await visit('/concept/locks-mvcc', /Interactive/)
    await waitFor(() => expect(c.querySelector('.seq-svg')).not.toBeNull())
    const msgs = () => c.querySelectorAll('.seq-msg').length
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(msgs()).toBe(2)
    fireEvent.click(rail(c)[1])
    expect(msgs()).toBe(4)
    fireEvent.click(rail(c)[2])
    expect(node('db').textContent).toMatch(/stock = 0/)
    expect(node('db').textContent).toMatch(/oversold/)
    fireEvent.click(rail(c)[3])
    expect(node('db').textContent).toMatch(/row locked by A/)
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/B waits for the row lock/)
    fireEvent.click(rail(c)[5])
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/no waiting/)
    fireEvent.click(rail(c)[6])
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/deadlock found/)
  })

  it('concurrency basics (sequence): the lost update is not spoiled, a lock appears at the fix, and the deadlock needs a second lock', async () => {
    const c = await visit('/concept/concurrency-basics', /Interactive/)
    await waitFor(() => expect(c.querySelector('.seq-svg')).not.toBeNull())
    const msgs = () => c.querySelectorAll('.seq-msg').length
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('lock').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(msgs()).toBe(4)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/51/)
    expect(c.querySelector('.seq-svg')!.textContent).not.toMatch(/51/)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.stage-hud')!.textContent).toMatch(/51/)
    fireEvent.click(rail(c)[4])
    expect(node('lock').classList.contains('gone')).toBe(false)
    expect(node('counter').textContent).toMatch(/counter = 52/)
    expect(msgs()).toBe(6)
    fireEvent.click(rail(c)[5])
    expect(node('lockb').classList.contains('gone')).toBe(false)
    expect(c.querySelectorAll('.seq-msg.pk-fail').length).toBe(2)               // each thread waits for the other's lock
  })

  it('production migrations (sequence): v2 is not there until the deploy, the one-step rename breaks v1, and expand keeps it working', async () => {
    const c = await visit('/concept/prod-ops', /Interactive/)
    await waitFor(() => expect(c.querySelector('.seq-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('v2').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('v2').classList.contains('gone')).toBe(false)
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/column does not exist/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/rows, still works/)
    fireEvent.click(rail(c)[5])
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/DROP COLUMN total/)
  })

  it('ticket booking (sequence): the double hold is shown as a race, the lock makes Bob wait, the payment callback repeats and books once', async () => {
    const c = await visit('/concept/lld-ticket-booking', /Interactive/)
    await waitFor(() => expect(c.querySelector('.seq-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('lock').classList.contains('gone')).toBe(true)
    expect(node('pay').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelectorAll('.seq-msg').length).toBe(4)
    fireEvent.click(rail(c)[2])
    expect(node('lock').classList.contains('gone')).toBe(false)
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/A2 is taken/)
    fireEvent.click(rail(c)[5])
    expect(node('pay').classList.contains('gone')).toBe(false)
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/callback again: same key/)
  })

  it('JavaScript utilities (sequence): five keystrokes make five calls, debounce makes one, and the throttle question does not show its answer', async () => {
    const c = await visit('/concept/js-utility-functions', /Interactive/)
    await waitFor(() => expect(c.querySelector('.seq-svg')).not.toBeNull())
    const msgs = () => c.querySelectorAll('.seq-msg').length
    expect(msgs()).toBe(0)
    fireEvent.click(rail(c)[1])
    expect(msgs()).toBe(5)
    expect(c.querySelectorAll('.seq-msg.pk-fail').length).toBe(5)               // four of them wasted
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/one call: q=react/)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(msgs()).toBe(5)
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/Throttle/)
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/Calls out|2 of 5/)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.seq-svg')!.textContent).toMatch(/from the cache/)
  })

  it('vending machine states (state diagram): Idle first, the walkthrough question is neutral, and OutOfStock is a new card in the trail', async () => {
    const c = await visit('/concept/lld-state-machine', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.trail')!.textContent).toMatch(/Idle/)
    expect(node('out').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('idle').textContent).toMatch(/every method checks/)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/ignored|nothing happens|invalid/i)
    fireEvent.click(rail(c)[5])
    expect(node('out').classList.contains('gone')).toBe(false)
    expect(c.querySelector('.trail')!.textContent).toMatch(/OutOfStock/)
    expect(c.querySelector('.stage-hud')!.textContent).toMatch(/OutOfStock/)
    expect(c.querySelector('.trail .chip.bad')).toBeNull()          // entering OutOfStock is a transition, not a refused event
  })

  it('system design (architecture): the cache, replica and queue appear one at a time, and the rate is a question before it is an answer', async () => {
    const c = await visit('/concept/system-design', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('cache').classList.contains('gone')).toBe(true)
    expect(node('q').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-hud')!.textContent).toMatch(/1,000,000/)
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/about 12|about 35/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.stage-hud')!.textContent).toMatch(/about 12/)
    fireEvent.click(rail(c)[3])
    expect(node('cache').classList.contains('gone')).toBe(false)
    expect(node('rep').classList.contains('gone')).toBe(false)
    expect(node('q').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[4])
    expect(node('q').classList.contains('gone')).toBe(false)
  })

  it('web security (architecture): the attack is a red path, the parameterised query is a normal one, and the XSS question is not answered on screen', async () => {
    const c = await visit('/concept/web-security', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('bad').textContent).toMatch(/OR/)
    expect(node('db').textContent).toMatch(/every row returned/)
    fireEvent.click(rail(c)[1])
    expect(node('db').textContent).toMatch(/treated as data/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/escape|safe|script/i)
    fireEvent.click(rail(c)[4])
    expect(node('app').textContent).toMatch(/CSRF token checked/)
  })

  it('frontend testing (architecture): the end-to-end layer and the stub arrive later, and the query question is not answered on screen', async () => {
    const c = await visit('/concept/frontend-testing', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('pw').classList.contains('gone')).toBe(true)
    expect(node('stub').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('test').textContent).toMatch(/fails after a rename/)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/queryBy|findBy|throws/i)
    fireEvent.click(rail(c)[5])
    expect(node('pw').classList.contains('gone')).toBe(false)
    expect(node('stub').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[6])
    expect(node('stub').classList.contains('gone')).toBe(false)
  })

  it('React state (architecture): the reducer and context arrive late, and the two-booleans question is not answered on screen', async () => {
    const c = await visit('/concept/react-state-management', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('red').classList.contains('gone')).toBe(true)
    expect(node('ctx').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/impossible|4 states|four/i)
    fireEvent.click(rail(c)[7])
    expect(node('red').classList.contains('gone')).toBe(false)
    expect(node('ctx').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[8])
    expect(node('ctx').classList.contains('gone')).toBe(false)
    expect(node('deep').classList.contains('gone')).toBe(false)
  })

  it('pandas ingestion (pipeline): stages finish one by one, the three questions are not answered on screen, and every stage is done at the end', async () => {
    const c = await visit('/concept/pandas-ingestion', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelectorAll('.pipe .chip').length).toBe(2)                       // file and DataFrame only at first
    expect(node('clean').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/category|float32/i)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.stage-hud')!.textContent).toMatch(/category/i)
    fireEvent.click(rail(c)[5])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('df').textContent).toMatch(/NaN/)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/skips|skipna/i)
    fireEvent.click(rail(c)[6])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/validate/i)
    expect(node('join').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[9])
    expect(c.querySelectorAll('.pipe .chip').length).toBe(6)
    expect(c.querySelectorAll('.pipe .chip.st-done').length).toBe(6)
  })

  it('Spark (pipeline, partitions, cache): nothing is "run" before the action, a shuffle moves rows into one partition per key, and the cache saves the second clean', async () => {
    const c = await visit('/concept/spark-batch', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    expect(c.querySelectorAll('.pipe .chip').length).toBe(5)
    expect(c.querySelectorAll('.pipe .chip.st-running').length).toBe(0)
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-hud')!.textContent).not.toMatch(/lazy|do no work/i)
    fireEvent.click(rail(c)[1])
    expect(c.querySelectorAll('.pipe .chip.st-running').length).toBe(5)
    fireEvent.click(rail(c)[2])
    expect(c.querySelectorAll('.pipe .chip.st-failed').length).toBe(2)            // the typo and the action that exposed it
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => /shuffle/i.test(b.textContent ?? ''))!)
    await waitFor(() => expect(c.querySelector('[data-node="n3"] .tbl-row')).not.toBeNull())
    expect(c.querySelector('[data-node="n3"]')!.textContent).toMatch(/B/)
  })

  it('infrastructure as code (pipeline, plan table): the second apply is a question first, the state is written at apply, and drift shows as one plan row', async () => {
    const c = await visit('/concept/infrastructure-as-code', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/no changes|nothing to do/i)
    expect(node('st').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('st').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.stage-canvas')!.textContent).toMatch(/No changes/)
    expect(c.querySelectorAll('.pipe .chip.st-done').length).toBe(3)
  })

  it('Python internals (default list, names, GIL): the default list grows across calls, the GIL is held by one thread at a time, and the predict steps do not give the answer away', async () => {
    const c = await visit('/concept/python-internals', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/\[1, 2\]/)
    expect(node('c1').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('dflt').textContent).toMatch(/same object/)
    expect(node('dflt').querySelectorAll('.tbl-row').length).toBe(2)
    fireEvent.click(rail(c)[3])
    expect(node('n1').classList.contains('gone')).toBe(false)
  })

  it('Python internals, GIL scene: one thread holds the lock, the others are blocked, and an I/O wait hands it over', async () => {
    const c = await visit('/concept/python-internals', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => /GIL/.test(b.textContent ?? ''))!)
    await waitFor(() => expect(c.querySelector('.seq-svg')).not.toBeNull())
    const msgs = () => c.querySelectorAll('.seq-msg').length
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(msgs()).toBe(3)
    expect(c.querySelectorAll('.seq-msg.pk-fail').length).toBe(2)                 // two threads waiting for the GIL
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.stage-hud')!.textContent).toMatch(/Thread 2/)
    expect(msgs()).toBe(3)
    fireEvent.click(rail(c)[2])
    expect(msgs()).toBe(4)
  })

  it('indexing (B-tree cards): the tree appears at the index step, one leaf is read, a composite question has no answer on screen, and writes touch every index', async () => {
    const c = await visit('/concept/indexing', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const hud = () => c.querySelector('.stage-hud')?.textContent ?? ''
    expect(node('root').classList.contains('gone')).toBe(true)
    expect(node('table').querySelectorAll('.tbl-row.op-read').length).toBe(4)                  // no index: every row is read
    fireEvent.click(rail(c)[1])
    expect(node('root').classList.contains('gone')).toBe(false)
    expect(node('l1').classList.contains('as-dim')).toBe(true)
    expect(node('l2').classList.contains('as-dim')).toBe(false)
    expect(node('table').textContent).toMatch(/about 50 rows/)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(hud()).not.toMatch(/about 50/)
    fireEvent.click(rail(c)[3])
    expect(hud()).toMatch(/10,000,000/)
    fireEvent.click(rail(c)[4])
    expect(node('l1').textContent).toMatch(/Partial index/)
    expect(node('l3').textContent).toMatch(/Covering index/)
    fireEvent.click(rail(c)[5])
    expect(node('root').textContent).toMatch(/also updated/)
    expect(node('l2').textContent).toMatch(/also updated/)
  })

  it('parking lot (class cards): classes appear as the nouns are found, the unpark question is not answered, trucks are data, and the double booking is red', async () => {
    const c = await visit('/concept/lld-parking-lot', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('lot').classList.contains('arch-class')).toBe(true)
    expect(node('spot').classList.contains('gone')).toBe(true)
    expect(node('lot').querySelectorAll('.cls-row').length).toBe(2)
    fireEvent.click(rail(c)[1])
    expect(node('spot').classList.contains('gone')).toBe(false)
    expect(node('lot').querySelectorAll('.cls-row.op-insert').length).toBe(1)
    fireEvent.click(rail(c)[2])
    expect(node('tick').classList.contains('gone')).toBe(false)
    expect(node('price').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/already used|raise/i)
    fireEvent.click(rail(c)[4])
    expect(node('price').textContent).toMatch(/«interface»/)
    expect(node('rate').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[5])
    expect(node('spot').textContent).toMatch(/TRUCK/)
    fireEvent.click(rail(c)[6])
    expect(node('spot').classList.contains('as-hot')).toBe(true)
  })

  it('elevator (state cards): the cars appear as they are introduced, the stop question is not answered, the car modes get a state trail and the lock arrives last', async () => {
    const c = await visit('/concept/lld-elevator', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('btn').classList.contains('gone')).toBe(false)
    expect(node('ctl').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('ctl').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('e2').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('e2').classList.contains('gone')).toBe(false)
    expect(node('idle').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[4])
    expect(node('btn').classList.contains('gone')).toBe(true)
    expect(node('idle').classList.contains('gone')).toBe(false)
    expect([...c.querySelectorAll('.trail li.chip')].map((e) => e.textContent)).toEqual(['Idle'])
    expect(node('lock').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[5])
    expect(node('lock').classList.contains('gone')).toBe(false)
    expect(node('oos').classList.contains('as-hot')).toBe(true)
  })

  it('splitwise (table cards): the money tables fill in step by step, the whole-cent question is not answered, and the pipeline strip ends all done', async () => {
    const c = await visit('/concept/lld-splitwise', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const stages = () => [...c.querySelectorAll('.pipe .chip')].map((e) => e.className)
    expect(node('exp').querySelectorAll('.tbl-row').length).toBe(1)
    expect(node('strat').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/34, 33/)
    fireEvent.click(rail(c)[3])
    expect(node('ledger').querySelectorAll('.tbl-row.op-insert').length).toBe(3)
    expect(node('strat').textContent).toMatch(/34, 33, 33/)
    fireEvent.click(rail(c)[4])
    expect(node('pay').querySelectorAll('.tbl-row').length).toBe(2)
    fireEvent.click(rail(c)[5])
    expect(stages().length).toBe(5)
    expect(stages().every((s) => s.includes('st-done'))).toBe(true)
  })

  it('React rendering (cards and tables): the trigger, render and commit strip fills in, the queue table shows three equal writes, and the index-key bug turns red', async () => {
    const c = await visit('/concept/react-rendering', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const scene = async (name: RegExp) => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => name.test(b.textContent ?? ''))!); await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull()) }
    expect(c.querySelectorAll('.pipe .chip').length).toBe(3)
    expect(c.querySelectorAll('.pipe .chip.st-running').length).toBe(1)
    fireEvent.click(rail(c)[2])
    expect(c.querySelectorAll('.pipe .chip.st-done').length).toBe(2)
    await scene(/snapshot/i)
    await waitFor(() => expect(c.querySelector('[data-node="rend"]')).not.toBeNull())
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('q').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('q').querySelectorAll('.tbl-row').length).toBe(3)
    expect(node('nx').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('nx').textContent).toMatch(/number = 3/)
    await scene(/keys/i)
    await waitFor(() => expect(c.querySelector('[data-node="idx"]')).not.toBeNull())
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('ids').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('idx').classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('ids').classList.contains('gone')).toBe(false)
    expect(node('ids').querySelectorAll('.tbl-row').length).toBe(2)
  })

  it('Django testing (table cards): the test database fills and empties with each test, the question is not answered, and the pyramid grows from the bottom', async () => {
    const c = await visit('/concept/django-testing', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const scene = async (name: RegExp) => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => name.test(b.textContent ?? ''))!); await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull()) }
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('n1').querySelectorAll('.tbl-row').length).toBe(0)
    expect(c.querySelector('.stage-canvas')!.textContent).not.toMatch(/rolled back/i)
    fireEvent.click(rail(c)[1])
    expect(node('n1').querySelectorAll('.tbl-row.op-insert').length).toBe(1)
    fireEvent.click(rail(c)[2])
    expect(node('n1').querySelectorAll('.tbl-row.op-delete').length).toBe(1)
    fireEvent.click(rail(c)[3])
    expect(node('n1').querySelectorAll('.tbl-row').length).toBe(0)
    fireEvent.click(rail(c)[4])
    expect(c.querySelectorAll('.pipe .chip.st-done').length).toBe(3)
    await scene(/what to test/i)
    await waitFor(() => expect(c.querySelector('[data-node="unit"]')).not.toBeNull())
    expect(node('fail').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('fail').classList.contains('gone')).toBe(false)
  })

  it('incident management (timeline and tables): the six stages fill in as the incident moves on, the roles table replaces the checklist, and blame turns red against the blameless fix', async () => {
    const c = await visit('/concept/incident-management', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const scene = async (name: RegExp) => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => name.test(b.textContent ?? ''))!); await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull()) }
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelectorAll('.pipe .chip').length).toBe(6)
    expect(node('chk').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('chk').classList.contains('gone')).toBe(false)
    expect(node('chk').querySelectorAll('.tbl-row').length).toBe(3)
    fireEvent.click(rail(c)[2])
    expect(node('chk').classList.contains('gone')).toBe(true)
    expect(node('roles').querySelectorAll('.tbl-row').length).toBe(3)
    fireEvent.click(rail(c)[5])
    expect(c.querySelectorAll('.pipe .chip.st-done').length).toBe(5)
    await scene(/blame/i)
    await waitFor(() => expect(c.querySelector('[data-node="blame"]')).not.toBeNull())
    expect(node('fix').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('blame').classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('fix').querySelectorAll('.tbl-row').length).toBe(2)
  })

  it('web performance and accessibility (tables): the vitals show their targets first, each fix changes one row, and the keyboard tables swap by step', async () => {
    const c = await visit('/concept/web-performance-a11y', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const scene = async (name: RegExp) => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => name.test(b.textContent ?? ''))!); await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull()) }
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('lcp').querySelectorAll('.tbl-row').length).toBe(1)
    expect(node('img').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('img').classList.contains('gone')).toBe(false)
    expect(node('lcp').querySelectorAll('.tbl-row').length).toBe(2)
    expect(node('lcp').textContent).toMatch(/4\.1 s/)
    fireEvent.click(rail(c)[2])
    expect(node('lcp').textContent).toMatch(/1\.9 s/)
    fireEvent.click(rail(c)[3])
    expect(node('js').classList.contains('gone')).toBe(false)
    expect(node('inp').querySelectorAll('.tbl-row').length).toBe(3)
    fireEvent.click(rail(c)[4])
    expect(node('cls').querySelectorAll('.tbl-row').length).toBe(3)
    await scene(/keyboard/i)
    await waitFor(() => expect(c.querySelector('[data-node="t1"]')).not.toBeNull())
    expect(node('t1').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('t1').classList.contains('gone')).toBe(false)
    expect(node('n1').classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('t1').classList.contains('gone')).toBe(true)
    expect(node('t2').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[3])
    expect(node('t3').querySelectorAll('.tbl-row').length).toBe(4)
  })

  it('ML system design (strip and tables): one detail table per stage, the split table appears on the evaluate step, and the threshold decides each payment', async () => {
    const c = await visit('/concept/ml-system-design', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const scene = async (name: RegExp) => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => name.test(b.textContent ?? ''))!); await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull()) }
    expect(c.querySelectorAll('.pipe .chip').length).toBe(5)
    expect(node('fr').classList.contains('gone')).toBe(false)
    expect(node('sp').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('fr').classList.contains('gone')).toBe(true)
    expect(node('sp').querySelectorAll('.tbl-row').length).toBe(3)
    expect(c.querySelectorAll('.pipe .chip.st-done').length).toBe(3)
    fireEvent.click(rail(c)[4])
    expect(node('op').querySelectorAll('.tbl-row').length).toBe(4)
    await scene(/threshold/i)
    await waitFor(() => expect(c.querySelector('[data-node="th"]')).not.toBeNull())
    expect(c.querySelector('.predict')).not.toBeNull()
    for (const id of ['n0', 'n1', 'n2']) expect(node(id).textContent).not.toMatch(/block|approve/i)
    fireEvent.click(rail(c)[1])
    expect(node('n0').textContent).toMatch(/block/)
    expect(node('n1').textContent).toMatch(/approve/)
    fireEvent.click(rail(c)[2])
    expect(node('n1').textContent).toMatch(/block/)
    fireEvent.click(rail(c)[3])
    expect(node('n1').textContent).toMatch(/manual review/)
  })

  it('operating systems (cards and tables): each step shows its own table, the scheduling question gives only the jobs, and the page fault evicts a frame', async () => {
    const c = await visit('/concept/os-processes-memory', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('cs').classList.contains('gone')).toBe(true)
    expect(node('ram').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('cs').querySelectorAll('.tbl-row').length).toBe(4)
    fireEvent.click(rail(c)[2])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('cs').classList.contains('gone')).toBe(true)
    expect(node('jobs').querySelectorAll('.tbl-row').length).toBe(3)
    expect(node('jobs').textContent).not.toMatch(/12\.33|9\.67/)
    fireEvent.click(rail(c)[3])
    expect(node('ram').querySelectorAll('.tbl-row').length).toBe(4)
    expect(node('disk').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[4])
    expect(node('disk').classList.contains('gone')).toBe(false)
    expect(node('ram').classList.contains('as-hot')).toBe(true)
    expect(node('ram').textContent).toMatch(/page 5 \(loaded\)/)
    fireEvent.click(rail(c)[5])
    expect(node('ram').querySelectorAll('.tbl-row.op-delete').length).toBe(1)
    expect(node('pr').querySelectorAll('.tbl-row').length).toBe(2)
    fireEvent.click(rail(c)[6])
    expect(node('pr').classList.contains('gone')).toBe(true)
    expect(node('cmp').querySelectorAll('.tbl-row').length).toBe(3)
    fireEvent.click(rail(c)[7])
    expect(node('ck').querySelectorAll('.tbl-row').length).toBe(6)
  })

  it('observability and SLOs (tables): the three signals fill in one by one, the budget burns row by row, and only the symptom pages a human', async () => {
    const c = await visit('/concept/observability-slos', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    const scene = async (name: RegExp) => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.seg button')].find((b) => name.test(b.textContent ?? ''))!); await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull()) }
    expect(c.querySelectorAll('.pipe .chip').length).toBe(3)
    expect(node('n0').querySelectorAll('.tbl-row').length).toBe(0)
    fireEvent.click(rail(c)[1])
    expect(node('n0').querySelectorAll('.tbl-row').length).toBe(4)
    expect(node('n1').querySelectorAll('.tbl-row').length).toBe(0)
    fireEvent.click(rail(c)[2])
    expect(node('n1').querySelectorAll('.tbl-row').length).toBe(3)
    fireEvent.click(rail(c)[3])
    expect(node('n2').textContent).toMatch(/connection pool exhausted/)
    fireEvent.click(rail(c)[4])
    expect(c.querySelectorAll('.pipe .chip.st-done').length).toBe(3)
    await scene(/budget/i)
    await waitFor(() => expect(c.querySelector('[data-node="bud"]')).not.toBeNull())
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('bud').querySelectorAll('.tbl-row').length).toBe(1)
    expect(node('bud').textContent).not.toMatch(/43 min/)
    fireEvent.click(rail(c)[1])
    expect(node('bud').textContent).toMatch(/43 min/)
    fireEvent.click(rail(c)[2])
    expect(node('bud').querySelectorAll('.tbl-row').length).toBe(5)
    expect(node('bud').classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('dec').querySelectorAll('.tbl-row').length).toBe(3)
    await scene(/page/i)
    await waitFor(() => expect(c.querySelector('[data-node="al"]')).not.toBeNull())
    expect(node('al').querySelectorAll('.tbl-row').length).toBe(2)
    expect(node('pg').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('al').classList.contains('gone')).toBe(true)
    expect(node('pg').classList.contains('gone')).toBe(false)
    expect(node('sym').classList.contains('as-hot')).toBe(true)
    fireEvent.click(rail(c)[2])
    expect(node('tk').classList.contains('gone')).toBe(false)
  })

  it('design patterns (class cards): the five patterns open and close the lesson, each pattern gets its own cards, and the fourth-subscriber question is not answered', async () => {
    const c = await visit('/concept/design-patterns', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    for (let k = 0; k < 5; k++) expect(node(`p${k}`).classList.contains('gone'), `p${k}`).toBe(false)
    expect(node('sc').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(node('sc').classList.contains('gone')).toBe(false)
    expect(node('p0').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    for (const id of ['pub', 's1', 's2', 's3']) expect(node(id).classList.contains('gone'), id).toBe(false)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('[data-node="s4"]')).toBeNull()
    fireEvent.click(rail(c)[6])
    expect(node('g2').textContent).toMatch(/A's change/)
    fireEvent.click(rail(c)[7])
    expect(node('r0').classList.contains('gone')).toBe(false)
    expect(node('sg').classList.contains('gone')).toBe(true)
  })

  it('Django model design (class cards): the model grows a field per step, the through model and rules arrive, and only the inheritance step shows the three kinds', async () => {
    const c = await visit('/concept/django-model-design', /Interactive/)
    await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
    const node = (id: string) => c.querySelector(`[data-node="${id}"]`)!
    expect(node('cls').classList.contains('arch-class')).toBe(true)
    expect(node('author').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[1])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(node('cls').textContent).toMatch(/subtitle/)
    expect(node('form').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[2])
    expect(node('credit').textContent).toMatch(/UniqueConstraint/)
    expect(node('form').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[3])
    expect(node('meta').classList.contains('gone')).toBe(false)
    fireEvent.click(rail(c)[4])
    expect(c.querySelector('.predict')).not.toBeNull()
    for (const id of ['ab', 'mt', 'px']) expect(node(id).classList.contains('gone'), id).toBe(false)
    expect(node('author').classList.contains('gone')).toBe(true)
    fireEvent.click(rail(c)[5])
    expect(node('qs').classList.contains('gone')).toBe(false)
    expect(node('px').classList.contains('gone')).toBe(true)
  })

  it('on a phone-width screen an architecture diagram stacks into one column instead of scrolling sideways', async () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: /max-width: 760px/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    try {
      const c = await visit('/concept/drf-internals', /Interactive/)
      await waitFor(() => expect(c.querySelector('.arch-svg')).not.toBeNull())
      fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Skip, just show me/.test(b.textContent ?? ''))!)
      expect(c.querySelector('.arch-svg')!.classList.contains('stack')).toBe(true)
      const cards = [...c.querySelectorAll<SVGGElement>('.arch-card')].map((g) => g.style.transform)
      expect(new Set(cards.map((t) => t.match(/translate\(([-\d.]+)px/)?.[1])).size).toBe(1)   // every card shares one column
      expect(c.querySelector('.swipe-hint')).toBeNull()
    } finally { window.matchMedia = real }
  })

  it('a predict step hides the explanation until you answer, then reveals it', async () => {
    const c = await visit('/concept/caching-at-scale', /Interactive/)
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
    const i = rail(c).findIndex((b) => /Hit rate/.test(b.textContent ?? ''))
    fireEvent.click(rail(c)[i])
    expect(c.querySelector('.predict')).not.toBeNull()
    expect(c.querySelector('.scallout')).toBeNull()
    const right = [...c.querySelectorAll<HTMLButtonElement>('.predict .opt')].find((b) => /10 times less/.test(b.textContent ?? ''))!
    fireEvent.click(right)
    await waitFor(() => expect(c.querySelector('.scallout')).not.toBeNull())
    expect(c.textContent).toMatch(/Correct\./)
  })

  it('the diagram changes between steps: consistent hashing moves keys onto a ring', async () => {
    const c = await visit('/concept/consistent-hashing', /Interactive/)
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
    const ringShown = () => c.querySelector('[data-node="ring"]:not(.gone)') !== null
    expect(ringShown()).toBe(false)
    fireEvent.click(rail(c).find((b) => /The ring/.test(b.textContent ?? ''))!)
    expect(ringShown()).toBe(true)
  })

  it('a failed node is marked down for assistive technology as well', async () => {
    const c = await visit('/concept/load-balancing', /Interactive/)
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
    fireEvent.click(rail(c).find((b) => /Health checks/.test(b.textContent ?? ''))!)
    const list = c.querySelector('.stage-canvas .sr-only, .net-panel .sr-only')?.textContent ?? ''
    expect(list).toMatch(/down/)
  })
})


describe('problem bank, step links and problem links', () => {
  it('lists the problems grouped by lesson, with difficulty', async () => {
    const c = await visit('/problems', /Problem bank/)
    await waitFor(() => expect(c.querySelectorAll('.problem-list li').length).toBeGreaterThanOrEqual(35))
    expect(c.textContent).toMatch(/Two Sum/)
    expect(c.textContent).toMatch(/Edit Distance/)
    // the bank grows over time, so compare with what the API holds instead of a fixed count
    const rows: { difficulty: string }[] = await (await fetch(`${API}/api/problems/`)).json()
    const hard = rows.filter((r) => r.difficulty === 'hard').length
    expect(hard).toBeGreaterThan(0)
    fireEvent.click(within(c).getByRole('button', { name: 'hard' }))
    expect(c.querySelectorAll('.problem-list li').length).toBe(hard)
  })

  it('a problem opens with its statement and starter code and marks it solved when every test passes', async () => {
    runMock.next = { results: [] }
    const c = await visit('/problems/two-sum', /Your code/)
    await waitFor(() => expect((c.querySelector('textarea.editor') as HTMLTextAreaElement).value).toMatch(/def two_sum/))
    expect(c.textContent).toMatch(/indices \[i, j\]/)
    fireEvent.click(within(c).getByRole('button', { name: 'Run tests' }))
    await waitFor(() => expect(c.textContent).toMatch(/All tests passed/))
    expect(JSON.parse(localStorage.getItem('intervio.solved') ?? '[]')).toContain('two-sum')
    expect(c.querySelectorAll('.case-list li.ok').length).toBeGreaterThanOrEqual(4)
  })

  it('failing tests, a stopped run and a syntax error are each reported, and nothing is marked solved', async () => {
    const c = await visit('/problems/two-sum', /Your code/)
    await waitFor(() => expect(c.querySelector('textarea.editor')).not.toBeNull())
    runMock.next = { results: [{ name: 'basic', ok: false, error: 'wrong answer' }, { name: 'duplicates', ok: true }] }
    fireEvent.click(within(c).getByRole('button', { name: 'Run tests' }))
    await waitFor(() => expect(c.textContent).toMatch(/1 of 2 tests passed/))
    expect(c.querySelector('.case-list li.bad')?.textContent).toMatch(/wrong answer/)
    runMock.next = { results: [], stopped: true }
    fireEvent.click(within(c).getByRole('button', { name: 'Run tests' }))
    await waitFor(() => expect(c.textContent).toMatch(/Stopped\./))
    runMock.next = { results: [], error: 'SyntaxError: invalid syntax' }
    fireEvent.click(within(c).getByRole('button', { name: 'Run tests' }))
    await waitFor(() => expect(c.textContent).toMatch(/did not run/))
    expect(localStorage.getItem('intervio.solved')).toBeNull()
    runMock.next = { results: [] }
  })

  it('hints are revealed one at a time and the solution only on request', async () => {
    const c = await visit('/problems/two-sum', /Your code/)
    await waitFor(() => expect(c.querySelector('textarea.editor')).not.toBeNull())
    expect(c.textContent).not.toMatch(/Reference solution/)
    fireEvent.click(within(c).getByRole('button', { name: /^Hint 0\// }))
    await waitFor(() => expect(c.querySelectorAll('.card ol li').length).toBe(1))
    fireEvent.click(within(c).getByRole('button', { name: 'Show a reference solution' }))
    await waitFor(() => expect(c.textContent).toMatch(/Reference solution/))
  })

  it('a data structures lesson links to its problems', async () => {
    const c = await visit('/concept/arrays-hashing?s=practice', /Common mistakes/)
    await waitFor(() => expect(c.textContent).toMatch(/Practice in the problem bank/))
    expect(c.querySelector('a[href="/problems/two-sum"]')).not.toBeNull()
  })

  it('the step of a lesson is in the URL: a link opens at that step, and Next updates it', async () => {
    const c = await visit('/concept/load-balancing#scene=1&step=3', /Interactive/)
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull())
    expect(c.querySelector('.stage-step')?.textContent).toMatch(/3\s*\/\s*\d+/)
    stageNext(c, 1)
    await waitFor(() => expect(window.location.hash).toBe('#scene=1&step=4'))
    window.history.pushState({}, '', '/')
  })
})

describe('everyday examples', () => {
  it('every lesson opens with a plain sentence, a story, a table of what each part means, and the hard words', async () => {
    for (const slug of ['caching-at-scale', 'arrays-hashing', 'keys']) {
      const c = await visit(`/concept/${slug}`, /Picture it first/)
      expect(c.querySelector('p.plain')?.textContent?.length).toBeGreaterThan(20)
      expect(c.textContent).toMatch(/What each part of the story means/)
      expect(c.querySelectorAll('.everyday tbody tr').length).toBeGreaterThanOrEqual(2)
      expect(c.textContent).toMatch(/Words you will meet/)
      expect(c.querySelectorAll('dl.words dt').length).toBeGreaterThanOrEqual(3)
      cleanup()
    }
  })
})

describe('a lesson is a short course', () => {
  it('opens on the story, shows where you are, and Continue moves one step at a time', async () => {
    const c = await visit('/concept/acid', /Picture it first/)
    expect(c.textContent).toMatch(/Step 1 of \d/)
    expect(c.querySelector('nav.lesson-steps li.cur')?.textContent).toMatch(/Picture it/)
    // only the story is on screen: no animation, no explanation, no quiz yet
    expect(c.querySelector('.stage')).toBeNull()
    expect(c.textContent).not.toMatch(/Understand it/)
    fireEvent.click(within(c).getByRole('button', { name: /^Continue: Watch it/ }))
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull(), { timeout: 15000 })
    expect(c.textContent).toMatch(/Step 2 of \d/)
    expect(window.location.search).toBe('?s=watch')
    fireEvent.click(within(c).getByRole('button', { name: /^Continue: Read/ }))
    await waitFor(() => expect(c.textContent).toMatch(/Understand it/))
    expect(c.querySelector('.stage')).toBeNull()
    fireEvent.click(within(c).getByRole('button', { name: /← Back/ }))
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull(), { timeout: 15000 })
  })

  it('a step can be linked to, and the last step offers the next lesson', async () => {
    const c = await visit('/concept/acid?s=finish', /Why this priority\?/)
    expect(c.querySelector('nav.lesson-steps li.cur')?.textContent).toMatch(/Finish/)
    expect(within(c).getByRole('link', { name: /Next lesson/ })).toBeTruthy()
  })

  it('lessons without code skip the Code step', async () => {
    const c = await visit('/concept/behavioral-star', /Picture it first/)
    expect(c.querySelector('nav.lesson-steps')?.textContent).not.toMatch(/Code|SQL/)
  })
})

describe('appearance: colour and font', () => {
  it('the top bar offers palettes and fonts, applies the choice and remembers it', async () => {
    localStorage.removeItem('intervio.look')
    const c = await visit('/', /Learn how it really works/)
    expect(document.documentElement.dataset.palette).toBe('ocean')
    expect(document.documentElement.dataset.font).toBe('jakarta')
    fireEvent.click(within(c).getByRole('button', { name: /Appearance/ }))
    const dialog = await within(c).findByRole('dialog', { name: /Colour and font/ })
    for (const name of [/Ocean/, /Sage/, /Lavender/, /Paper/, /Plus Jakarta Sans/, /Atkinson Hyperlegible/, /Source Serif/, /DM Sans/]) {
      expect(within(dialog).getByRole('button', { name })).toBeTruthy()
    }
    fireEvent.click(within(dialog).getByRole('button', { name: /^Lavender/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: /Atkinson Hyperlegible/ }))
    await waitFor(() => expect(document.documentElement.dataset.palette).toBe('lavender'))
    expect(document.documentElement.dataset.font).toBe('atkinson')
    expect(JSON.parse(localStorage.getItem('intervio.look') ?? '{}')).toEqual({ palette: 'lavender', font: 'atkinson' })
    localStorage.removeItem('intervio.look')
    document.documentElement.dataset.palette = 'ocean'
    document.documentElement.dataset.font = 'jakarta'
  })
})

describe('bugs that were fixed', () => {
  /** Replace fetch for the length of one test: `handler` answers the calls it knows and returns undefined for the rest. */
  async function withFetch(handler: (url: string, init?: RequestInit) => Response | undefined, body: () => Promise<void>) {
    const before = globalThis.fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init) ?? before(input, init))
    try { await body() } finally { vi.stubGlobal('fetch', before) }
  }
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

  it('the Tab key in the code editor keeps the caret after the inserted spaces', async () => {
    const c = await visit('/problems/two-sum', /Your code/)
    const box = within(c).getByLabelText('Python code') as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: 'ab' } })
    box.selectionStart = box.selectionEnd = 1
    fireEvent.keyDown(box, { key: 'Tab' })
    expect(box.value).toBe('a    b')
    await waitFor(() => expect(box.selectionStart).toBe(5))   // it used to jump to the end of the text (6)
    expect(box.selectionEnd).toBe(5)
  })

  it('progress made while signed out is moved into the account at sign-in', async () => {
    localStorage.setItem('intervio.token', 'tok')
    localStorage.setItem('intervio.user', 'sam')
    localStorage.setItem('intervio.progress', JSON.stringify(['concept:acid', 'concept:keys', 'not a key']))
    const sent: string[] = []
    await withFetch((url, init) => {
      if (url.includes('/api/progress/toggle/')) {
        const key = JSON.parse(String(init?.body)).key as string
        sent.push(key)
        return key === 'not a key' ? json({ error: 'Invalid key.' }, 400) : json({ key, done: true })
      }
      if (url.includes('/api/progress/')) return json({ keys: ['concept:acid'] })   // the account already has this one
    }, async () => {
      await visit('/', /Learn how it really works/)
      await waitFor(() => expect(localStorage.getItem('intervio.progress')).toBe('[]'))
      expect(sent).toEqual(['concept:keys', 'not a key'])   // only what the account lacked, and the bad key is skipped, not fatal
    })
  })

  it('a rejected saved token does not turn a public page into an error', async () => {
    localStorage.setItem('intervio.token', 'stale')
    localStorage.setItem('intervio.user', 'sam')
    const withToken: (string | undefined)[] = []
    await withFetch((url, init) => {
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization
      withToken.push(auth)
      if (auth) return json({ detail: 'Invalid token.' }, 401)
    }, async () => {
      const c = await visit('/', /Learn how it really works/)
      expect(c.textContent).not.toMatch(/service is down/)
    })
    expect(localStorage.getItem('intervio.token')).toBeNull()   // forgotten, so the next request is made as a visitor
    expect(withToken.some((a) => a === undefined)).toBe(true)
  })
})

describe('motion and interaction: app shell', () => {
  /** jsdom has no matchMedia. Report a narrow screen, where the course sidebar becomes a drawer. */
  const narrowScreen = () => {
    window.matchMedia = ((q: string) => ({
      matches: /max-width:\s*1000px/.test(q), media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true,
    })) as unknown as typeof window.matchMedia
  }
  afterEach(() => { delete (window as { matchMedia?: unknown }).matchMedia })

  it('drawer: closed it is out of the tab order; open it is a modal that takes focus and keeps Tab inside', async () => {
    narrowScreen()
    const c = await visit('/', /Learn how it really works/)
    const aside = c.querySelector('aside.sidebar') as HTMLElement
    const menuBtn = within(c).getByRole('button', { name: 'Open the course menu' })
    expect(aside.hasAttribute('inert')).toBe(true)
    expect(menuBtn.getAttribute('aria-expanded')).toBe('false')

    menuBtn.focus()
    fireEvent.click(menuBtn)
    await waitFor(() => expect(aside.getAttribute('role')).toBe('dialog'))
    expect(aside.getAttribute('aria-modal')).toBe('true')
    expect(aside.hasAttribute('inert')).toBe(false)
    expect(menuBtn.getAttribute('aria-expanded')).toBe('true')
    const closeBtn = within(aside).getByRole('button', { name: 'Close the course menu' })
    await waitFor(() => expect(document.activeElement).toBe(closeBtn))
    expect(document.documentElement.style.overflow).toBe('hidden')   // the page behind does not scroll

    const trackButtons = within(aside).getAllByRole('button', { expanded: false })
    const last = trackButtons[trackButtons.length - 1]
    last.focus()
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(document.activeElement).toBe(closeBtn)                     // wraps to the first control
    fireEvent.keyDown(closeBtn, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)                         // and back to the last
  })

  it('drawer: Escape and the scrim both close it, and focus goes back to the menu button', async () => {
    narrowScreen()
    const c = await visit('/', /Learn how it really works/)
    const aside = c.querySelector('aside.sidebar') as HTMLElement
    const menuBtn = within(c).getByRole('button', { name: 'Open the course menu' })

    menuBtn.focus(); fireEvent.click(menuBtn)
    await waitFor(() => expect(aside.hasAttribute('inert')).toBe(false))
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(aside.hasAttribute('inert')).toBe(true))
    await waitFor(() => expect(document.activeElement).toBe(menuBtn))
    expect(document.documentElement.style.overflow).toBe('')

    fireEvent.click(menuBtn)
    await waitFor(() => expect(aside.hasAttribute('inert')).toBe(false))
    fireEvent.click(c.querySelector('.scrim')!)
    await waitFor(() => expect(aside.hasAttribute('inert')).toBe(true))
    expect(menuBtn.getAttribute('aria-expanded')).toBe('false')
  })

  it('drawer: opening a lesson from it closes it and shows that lesson', async () => {
    narrowScreen()
    const c = await visit('/', /Learn how it really works/)
    const aside = c.querySelector('aside.sidebar') as HTMLElement
    fireEvent.click(within(c).getByRole('button', { name: 'Open the course menu' }))
    await waitFor(() => expect(aside.hasAttribute('inert')).toBe(false))
    fireEvent.click(within(aside).getByRole('button', { name: /Database engineering/ }))
    fireEvent.click(await within(aside).findByRole('link', { name: /Indexing/ }))
    await waitFor(() => expect(c.textContent).toMatch(/Picture it first/))
    expect(window.location.pathname).toBe('/concept/indexing')
    await waitFor(() => expect(aside.hasAttribute('inert')).toBe(true))
  })

  it('search: Ctrl+K opens it with focus in the box; the arrows move the highlight and stop at both ends', async () => {
    const c = await visit('/', /Learn how it really works/)
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const dialog = await within(c).findByRole('dialog', { name: 'Search the course' })
    const box = within(dialog).getByRole('combobox')
    await waitFor(() => expect(document.activeElement).toBe(box))
    fireEvent.change(box, { target: { value: 'index' } })
    const options = () => within(dialog).getAllByRole('option')
    const selected = () => options().findIndex((o) => o.getAttribute('aria-selected') === 'true')
    expect(options().length).toBeGreaterThan(2)
    expect(selected()).toBe(0)
    expect(box.getAttribute('aria-activedescendant')).toBe(options()[0].id)

    fireEvent.keyDown(box, { key: 'ArrowDown' }); fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(selected()).toBe(2)
    expect(box.getAttribute('aria-activedescendant')).toBe(options()[2].id)
    for (let i = 0; i < 5; i++) fireEvent.keyDown(box, { key: 'ArrowUp' })
    expect(selected()).toBe(0)                                         // stops at the top
    for (let i = 0; i < 40; i++) fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(selected()).toBe(options().length - 1)                     // and at the bottom
    fireEvent.change(box, { target: { value: 'indexing' } })
    expect(selected()).toBe(0)                                         // a new query starts at the top again

    fireEvent.keyDown(box, { key: 'Tab' })
    expect(document.activeElement).toBe(box)                          // Tab stays inside the dialog
  })

  it('search: Enter opens the highlighted lesson, closes the dialog and gives focus back', async () => {
    const c = await visit('/', /Learn how it really works/)
    const opener = within(c).getByRole('button', { name: 'Search the course' })
    opener.focus(); fireEvent.click(opener)
    const dialog = await within(c).findByRole('dialog', { name: 'Search the course' })
    const box = within(dialog).getByRole('combobox')
    fireEvent.change(box, { target: { value: 'indexing' } })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    const chosen = within(dialog).getAllByRole('option')[1].querySelector('.r-title')!.textContent!
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(within(c).queryByRole('dialog', { name: 'Search the course' })).toBeNull())
    await waitFor(() => expect(c.querySelector('h1')?.textContent).toContain(chosen))
    expect(document.activeElement).toBe(opener)
  })

  it('search: Escape closes it without navigating, and focus returns to where it was', async () => {
    const c = await visit('/', /Learn how it really works/)
    const opener = within(c).getByRole('button', { name: 'Search the course' })
    opener.focus(); fireEvent.click(opener)
    const dialog = await within(c).findByRole('dialog', { name: 'Search the course' })
    fireEvent.keyDown(within(dialog).getByRole('combobox'), { key: 'Escape' })
    await waitFor(() => expect(within(c).queryByRole('dialog', { name: 'Search the course' })).toBeNull())
    expect(window.location.pathname).toBe('/')
    expect(document.activeElement).toBe(opener)
  })

  it('the sidebar progress bar moves when a lesson is completed, and back when it is undone', async () => {
    const c = await visit('/concept/acid?s=finish', /Why this priority\?/)
    const bar = within(c).getByRole('progressbar', { name: 'Lessons completed' })
    expect(bar.getAttribute('aria-valuenow')).toBe('0')
    fireEvent.click(within(c).getByRole('button', { name: 'Mark concept complete' }))
    await waitFor(() => expect(bar.getAttribute('aria-valuenow')).toBe('1'))
    expect(c.querySelector('.side-progress-h')?.textContent).toMatch(/1 \/ \d+/)
    expect(c.querySelector('.burst'), 'the small completion burst plays').not.toBeNull()
    fireEvent.click(within(c).getByRole('button', { name: /Completed — undo/ }))
    await waitFor(() => expect(bar.getAttribute('aria-valuenow')).toBe('0'))
    expect(c.querySelector('.burst')).toBeNull()
  })

  it('the sidebar progress bar reports the real count to assistive technology', async () => {
    localStorage.setItem('intervio.progress', JSON.stringify(['concept:acid', 'concept:keys']))
    const c = await visit('/', /Learn how it really works/)
    const bar = within(c).getByRole('progressbar', { name: 'Lessons completed' })
    expect(bar.getAttribute('aria-valuenow')).toBe('2')
    expect(Number(bar.getAttribute('aria-valuemax'))).toBeGreaterThan(100)
    expect(c.querySelector('.side-progress-h')?.textContent).toMatch(/2 \/ \d+/)
  })
})

describe('motion and interaction: lessons and drills', () => {
  /** The stepper, the "Step n of m" line, the bottom bar and the step on screen must always agree. */
  function expectConsistentStep(c: HTMLElement) {
    const n = Number(c.querySelector('.lesson-count')!.textContent!.match(/Step (\d+)/)![1])
    const items = [...c.querySelectorAll('nav.lesson-steps li')]
    expect(items.indexOf(c.querySelector('nav.lesson-steps li.cur')!)).toBe(n - 1)
    expect(c.querySelectorAll('nav.lesson-steps li.past')).toHaveLength(n - 1)
    expect(c.querySelectorAll('nav.lesson-steps [aria-current="step"]')).toHaveLength(1)
    expect(c.querySelectorAll('nav.lesson-steps .step-ring')).toHaveLength(1)
    expect(c.querySelector('.lesson-nav-mid')?.textContent).toBe(c.querySelector('nav.lesson-steps li.cur .lname')?.textContent)
    expect(c.querySelectorAll('.step-view')).toHaveLength(1)
    return n
  }

  it('a step change shows one step at a time, keeps the stepper in step, and moves focus to the new heading', async () => {
    const c = await visit('/concept/acid', /Picture it first/)
    expect(expectConsistentStep(c)).toBe(1)
    expect(document.activeElement?.tagName).not.toBe('H2')            // arriving at a lesson does not move focus
    fireEvent.click(within(c).getByRole('button', { name: /^Continue: Watch it/ }))
    await waitFor(() => expect(c.querySelector('.stage')).not.toBeNull(), { timeout: 15000 })
    fireEvent.click(within(c).getByRole('button', { name: /^Continue: Read/ }))
    await waitFor(() => expect(c.textContent).toMatch(/Understand it/))
    expect(expectConsistentStep(c)).toBe(3)
    expect(c.querySelector('.stage'), 'the previous step is gone at once').toBeNull()
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Understand it'))
  })

  it('rapid Continue and Back clicks always settle on one consistent step', async () => {
    const c = await visit('/concept/keys', /Picture it first/)
    const next = () => within(c).getByRole('button', { name: /^Continue:/ })
    const back = () => within(c).getByRole('button', { name: /← Back/ })
    for (let k = 0; k < 4; k++) fireEvent.click(next())
    fireEvent.click(back()); fireEvent.click(next()); fireEvent.click(back())
    await waitFor(() => expectConsistentStep(c))
    // jumping straight to a step from the stepper is consistent too
    fireEvent.click(within(c.querySelector('nav.lesson-steps') as HTMLElement).getByRole('button', { name: /Finish/ }))
    await waitFor(() => expect(c.textContent).toMatch(/Why this priority\?/))
    expectConsistentStep(c)
  })

  it('flashcards: the bar follows the deck, a double click grades once, focus moves to the next card, and the round ends in a scorecard', async () => {
    const c = await visit('/interview', /Interview drill/)
    const deck = c.querySelector('.deck') as HTMLElement
    const bar = within(deck).getByRole('progressbar', { name: 'Cards done' })
    expect(bar.getAttribute('aria-valuenow')).toBe('0')

    fireEvent.click(within(deck).getByRole('button', { name: 'Show answer' }))
    await waitFor(() => expect(document.activeElement?.textContent).toBe('✗ Missed it'))   // focus is not lost when the button goes
    const got = within(deck).getByRole('button', { name: '✓ Got it' })
    fireEvent.click(got); fireEvent.click(got)                       // the second click lands on the card that is leaving
    await waitFor(() => expect(bar.getAttribute('aria-valuenow')).toBe('1'))
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Show answer'))

    for (let k = 1; k < 10; k++) {
      fireEvent.click(await within(deck).findByRole('button', { name: 'Show answer' }))
      await waitFor(() => expect(within(deck).getAllByRole('button', { name: /Got it|Missed it/ })).toHaveLength(2))
      fireEvent.click(within(deck).getByRole('button', { name: k % 2 ? '✗ Missed it' : '✓ Got it' }))
      await waitFor(() => expect(bar.getAttribute('aria-valuenow')).toBe(String(k + 1)))
    }
    expect(await within(deck).findByRole('img', { name: '5 of 10 correct' })).toBeTruthy()
    expect(deck.textContent).toMatch(/5 \/ 10 correct/)
    expect(deck.querySelectorAll('.missed li')).toHaveLength(5)
  })
})

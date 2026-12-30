// Motion system tests that need no API: the shared reduced-motion preference, its effect on Framer Motion's config,
// interruptible counters, disclosures under rapid clicks, and the progress ring. Run: npm test
import { useContext, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MotionConfigContext, MotionGlobalConfig } from 'framer-motion'
import { Collapse, MotionProvider, useCountUp } from './motion'
import { Ring } from './components/Ring'
import { useMotion } from './theme'

/** A controllable prefers-reduced-motion media query (jsdom has no matchMedia). */
function fakeReduceQuery(initial: boolean) {
  const state = { on: initial }
  const listeners = new Set<() => void>()
  window.matchMedia = ((query: string) => ({
    get matches() { return query.includes('prefers-reduced-motion') ? state.on : false },
    media: query, onchange: null,
    addEventListener: (_: string, l: () => void) => { listeners.add(l) },
    removeEventListener: (_: string, l: () => void) => { listeners.delete(l) },
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => true,
  })) as unknown as typeof window.matchMedia
  return { set(on: boolean) { state.on = on; listeners.forEach((l) => l()) } }
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  delete (window as { matchMedia?: unknown }).matchMedia
  MotionGlobalConfig.skipAnimations = true
  vi.useRealTimers()
})

describe('reduced motion', () => {
  function Probe({ id }: { id: string }) {
    const { reducedMotion } = useContext(MotionConfigContext)
    const { reduced, forced, set } = useMotion()
    return (
      <div data-testid={id}>
        <span className="cfg">{reducedMotion}</span><span className="reduced">{String(reduced)}</span>
        <button onClick={() => set(!forced)}>{forced ? 'Back to reduced motion' : 'Play animations anyway'}</button>
      </div>
    )
  }
  const read = (id: string) => ({
    cfg: screen.getByTestId(id).querySelector('.cfg')!.textContent,
    reduced: screen.getByTestId(id).querySelector('.reduced')!.textContent,
  })

  beforeEach(() => {
    // start from "not forced", whatever an earlier test chose (the preference is shared app-wide state)
    let set: ((on: boolean) => void) | undefined
    function Reset() { set = useMotion().set; return null }
    render(<Reset />); act(() => set?.(false)); cleanup()
  })

  it('follows the system setting: Framer Motion drops movement and the whole app agrees', () => {
    fakeReduceQuery(true)
    render(<MotionProvider><Probe id="a" /><Probe id="b" /></MotionProvider>)
    expect(read('a')).toEqual({ cfg: 'user', reduced: 'true' })
    expect(read('b').reduced).toBe('true')
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })

  it('"play animations anyway" switches every consumer at once, is remembered, and can be undone', () => {
    fakeReduceQuery(true)
    render(<MotionProvider><Probe id="a" /><Probe id="b" /></MotionProvider>)
    fireEvent.click(screen.getAllByRole('button', { name: 'Play animations anyway' })[0])
    expect(read('a')).toEqual({ cfg: 'never', reduced: 'false' })
    expect(read('b')).toEqual({ cfg: 'never', reduced: 'false' })   // the other component did not have to re-read storage
    expect(document.documentElement.dataset.motion).toBe('on')     // the CSS kill-switch steps aside too
    expect(localStorage.getItem('intervio.motion')).toBe('on')
    fireEvent.click(screen.getAllByRole('button', { name: 'Back to reduced motion' })[1])
    expect(read('a')).toEqual({ cfg: 'user', reduced: 'true' })
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })

  it('reacts when the system setting changes while the app is open', () => {
    const os = fakeReduceQuery(false)
    render(<MotionProvider><Probe id="a" /></MotionProvider>)
    expect(read('a').reduced).toBe('false')
    act(() => os.set(true))
    expect(read('a').reduced).toBe('true')
    act(() => os.set(false))
    expect(read('a').reduced).toBe('false')
  })

  it('counters jump straight to their value when motion is reduced, even with animations enabled', () => {
    fakeReduceQuery(true)
    MotionGlobalConfig.skipAnimations = false
    function C() { return <span data-testid="n">{useCountUp(42)}</span> }
    render(<MotionProvider><C /></MotionProvider>)
    expect(screen.getByTestId('n').textContent).toBe('42')
  })
})

describe('progress animations', () => {
  function Counter() {
    const [v, setV] = useState(100)
    return <><span data-testid="n">{useCountUp(v)}</span><button onClick={() => setV(200)}>more</button></>
  }

  it('a counter climbs from 0, and a new value mid-count continues from where it is instead of restarting', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    MotionGlobalConfig.skipAnimations = false
    render(<MotionProvider><Counter /></MotionProvider>)
    const n = () => Number(screen.getByTestId('n').textContent)
    expect(n()).toBe(0)
    act(() => { vi.advanceTimersByTime(150) })
    const mid = n()
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(100)
    fireEvent.click(screen.getByRole('button', { name: 'more' }))   // interrupt
    act(() => { vi.advanceTimersByTime(16) })
    expect(n()).toBeGreaterThanOrEqual(mid)                          // no jump back to 0
    act(() => { vi.advanceTimersByTime(1000) })
    expect(n()).toBe(200)
  })

  it('unmounting mid-count stops the animation cleanly', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    MotionGlobalConfig.skipAnimations = false
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<MotionProvider><Counter /></MotionProvider>)
    act(() => { vi.advanceTimersByTime(100) })
    unmount()
    act(() => { vi.advanceTimersByTime(1000) })
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })

  it('the ring names the real percentage at once, while its number counts up', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    MotionGlobalConfig.skipAnimations = false
    render(<MotionProvider><Ring pct={40} /></MotionProvider>)
    expect(screen.getByRole('img', { name: '40% complete' })).toBeTruthy()
    expect(screen.getByRole('img').querySelector('text')!.textContent).toBe('0%')
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByRole('img').querySelector('text')!.textContent).toBe('40%')
  })
})

describe('disclosures', () => {
  function Disclosure() {
    const [open, setOpen] = useState(false)
    return <><button aria-expanded={open} onClick={() => setOpen((o) => !o)}>toggle</button><Collapse open={open}><p>The answer</p></Collapse></>
  }

  it('rapid clicks always end in the state of the last click, with the content shown at most once', async () => {
    render(<MotionProvider><Disclosure /></MotionProvider>)
    const btn = screen.getByRole('button', { name: 'toggle' })
    for (let i = 0; i < 5; i++) fireEvent.click(btn)                  // odd: open
    await waitFor(() => expect(screen.getAllByText('The answer')).toHaveLength(1))
    expect(btn.getAttribute('aria-expanded')).toBe('true')
    for (let i = 0; i < 4; i++) fireEvent.click(btn)                  // even: still open
    await waitFor(() => expect(screen.getAllByText('The answer')).toHaveLength(1))
    fireEvent.click(btn)                                               // closed
    await waitFor(() => expect(screen.queryByText('The answer')).toBeNull())
  })
})

/** Run `cb` once the browser is idle after the current work (or shortly after, where it cannot say), so prefetching
 *  never competes with the first paint. Returns a function that cancels it. */
export function whenIdle(cb: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(cb, { timeout: 3000 })
    return () => window.cancelIdleCallback(id)
  }
  const t = setTimeout(cb, 1500)
  return () => clearTimeout(t)
}

/** Start loading modules in the background; a failure (offline) just means they load on demand later. */
export const prefetch = (...loaders: (() => Promise<unknown>)[]) => () => whenIdle(() => { for (const load of loaders) load().catch(() => {}) })

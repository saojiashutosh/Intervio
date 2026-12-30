import { MotionGlobalConfig } from 'framer-motion'

// Animations finish at once in tests: a closed panel is gone on the next check instead of after its exit animation,
// and counters show their final number straight away.
MotionGlobalConfig.skipAnimations = true

// jsdom has no IntersectionObserver. This stand-in reports every observed element as on screen (asynchronously, as the
// real one does), so scroll-triggered reveals run their real code path in tests.
if (typeof globalThis.IntersectionObserver === 'undefined') {
  class InViewEverything {
    readonly root = null
    readonly rootMargin = '0px'
    readonly thresholds = [0]
    constructor(private readonly callback: IntersectionObserverCallback) {}
    observe(target: Element) {
      queueMicrotask(() => this.callback([{
        target, isIntersecting: true, intersectionRatio: 1, time: 0,
        boundingClientRect: target.getBoundingClientRect(), intersectionRect: target.getBoundingClientRect(), rootBounds: null,
      }], this as unknown as IntersectionObserver))
    }
    unobserve() {}
    disconnect() {}
    takeRecords() { return [] }
  }
  globalThis.IntersectionObserver = InViewEverything as unknown as typeof IntersectionObserver
}

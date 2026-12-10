import type { LookItem } from '../viz/stage/look'

/** The side card every lesson's player shows next to its diagram. Both are plain presentation: what they say comes from the scene and the current step. */

export function LookCard({ items, step, locked, onFocus }: { items: LookItem[]; step: number; locked: boolean; onFocus: (ids: string[] | null) => void }) {
  return (
    <section className="insight look" aria-label="What to look at" aria-live="polite">
      <h4>What to look at</h4>
      {locked ? (
        <p className="muted small">Answer the question first. This panel then tells you what to watch for.</p>
      ) : (
        <ol key={step}>
          {items.map((it, k) => (
            <li key={k} onMouseEnter={() => it.nodes.length && onFocus(it.nodes)} onMouseLeave={() => onFocus(null)} onFocus={() => it.nodes.length && onFocus(it.nodes)} onBlur={() => onFocus(null)} tabIndex={it.nodes.length ? 0 : undefined}>
              <span className="n" aria-hidden>{k + 1}</span>
              <span>{it.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

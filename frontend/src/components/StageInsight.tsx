import type { Complexity } from '../types'
import type { LookItem } from '../viz/stage/look'

/** The two side cards every lesson's player shows next to its diagram. Both are plain presentation: what they say comes from the scene and the current step. */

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

export function ComplexityCard({ complexity }: { complexity: Complexity }) {
  const rows = complexity.rows
  const hasSpace = rows.some((r) => r.space)
  const single = rows.length === 1
  return (
    <section className="insight cx" aria-label="Time and space complexity">
      <h4>Complexity</h4>
      {single ? (
        <dl className="cx-one">
          <div><dt>Time</dt><dd>{rows[0].time}</dd></div>
          {rows[0].space && <div><dt>Space</dt><dd>{rows[0].space}</dd></div>}
          {rows[0].op && rows[0].op !== 'Whole run' && <p className="muted small cx-op">{rows[0].op}</p>}
        </dl>
      ) : (
        <table>
          <thead><tr><th scope="col">Operation</th><th scope="col">Time</th>{hasSpace && <th scope="col">Space</th>}</tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.op}><th scope="row">{r.op}</th><td>{r.time}</td>{hasSpace && <td>{r.space ?? ''}</td>}</tr>)}
          </tbody>
        </table>
      )}
      {complexity.note && <p className="muted small cx-note">{complexity.note}</p>}
    </section>
  )
}

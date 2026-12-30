import { useId, useState } from 'react'
import { Collapse } from '../motion'

/** A question that opens to show its answer (used in lessons and in the interview drill).
 *  Uncontrolled by default; pass `open` and `onToggle` to keep only one open at a time.
 *  The animation machinery mounts only once a question is first opened: Browse lists over a thousand of these. */
export function QA({ q, a, open: openProp, onToggle }: { q: string; a: string; open?: boolean; onToggle?: () => void }) {
  const [own, setOwn] = useState(false)
  const [touched, setTouched] = useState(false)
  const open = openProp ?? own
  const id = useId()
  const toggle = () => { setTouched(true); if (onToggle) onToggle(); else setOwn((o) => !o) }
  return (
    <div className={`qa ${open ? 'open' : ''}`}>
      <button onClick={toggle} aria-expanded={open} aria-controls={id}>
        {q}<span className="qa-icon" aria-hidden="true" />
      </button>
      {(touched || open) && <Collapse open={open} id={id} appear><p className="qa-a">{a}</p></Collapse>}
    </div>
  )
}

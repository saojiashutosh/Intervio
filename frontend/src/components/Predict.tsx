import { useState } from 'react'
import { m } from 'framer-motion'
import { SPRING, fadeUp, shake } from '../motion'

/** "Predict, then watch": commit to a guess before the animation reveals the answer. */
export function Predict({ question, options, answer, why, onAnswer }: { question: string; options: string[]; answer: number; why: string; onAnswer?: () => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <div className="predict">
      <p className="predict-q"><span className="tag">Predict</span> {question}</p>
      <div className="predict-options" role="group" aria-label={question}>
        {options.map((o, i) => {
          const right = picked !== null && i === answer
          const wrong = picked !== null && i === picked && i !== answer
          return (
            <m.button
              key={o}
              disabled={picked !== null}
              className={`opt ${right ? 'right' : wrong ? 'wrong' : ''}`}
              animate={wrong ? shake : undefined}
              onClick={() => { setPicked(i); onAnswer?.() }}
            >
              {right && <m.span className="opt-mark" aria-hidden="true" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING.snappy}>✓</m.span>}
              {o}
            </m.button>
          )
        })}
      </div>
      {picked !== null && (
        <m.p className={`predict-result ${picked === answer ? 'good' : 'bad'}`} role="status" variants={fadeUp} initial="hidden" animate="show">
          {picked === answer ? 'Correct. ' : 'Not quite. '}{why}
        </m.p>
      )}
    </div>
  )
}

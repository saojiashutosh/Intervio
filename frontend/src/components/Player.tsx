import { useEffect, useState, type RefObject } from 'react'

/** The one animation player for every lesson: reset, back, play/pause, next, a step track you can click, speed and full screen.
 *  A lesson's diagram changes with the subject; this bar does not. */
export const SPEEDS = [0.5, 1, 1.5, 2] as const
export type Speed = (typeof SPEEDS)[number]

const KEY = 'intervio.player.speed'

/** The speed is remembered, so every lesson plays at the pace the learner picked. */
export function useSpeed(): [Speed, (s: Speed) => void] {
  const [speed, setSpeed] = useState<Speed>(() => {
    try { const v = Number(window.localStorage.getItem(KEY)); return (SPEEDS as readonly number[]).includes(v) ? (v as Speed) : 1 } catch { return 1 }
  })
  const set = (s: Speed) => { setSpeed(s); try { window.localStorage.setItem(KEY, String(s)) } catch { /* private mode: the speed just is not remembered */ } }
  return [speed, set]
}

const I = {
  play: <path d="M8 5.5v13l11-6.5z" />,
  pause: <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" />,
  back: <path d="M17 6v12L8.5 12zM7 6h2v12H7z" />,
  next: <path d="M7 6v12l8.5-6zM15 6h2v12h-2z" />,
  reset: <path d="M12 5a7 7 0 1 1-6.6 4.7l1.9.6A5 5 0 1 0 12 7V10L7.5 6.5 12 3z" />,
  full: <path d="M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z" />,
}
function Glyph({ d }: { d: keyof typeof I }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden>{I[d]}</svg>
}

export interface PlayerProps {
  step: number
  count: number
  titles: string[]
  playing: boolean
  speed: Speed
  /** the element that goes full screen */
  target: RefObject<HTMLElement | null>
  onSeek: (k: number) => void
  onToggle: () => void
  onReset: () => void
  onSpeed: (s: Speed) => void
}

export function Player({ step, count, titles, playing, speed, target, onSeek, onToggle, onReset, onSpeed }: PlayerProps) {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const f = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  const toggleFull = () => {
    const el = target.current
    if (!el) return
    if (document.fullscreenElement) void document.exitFullscreen?.()
    else void el.requestFullscreen?.()
  }
  const pct = count > 1 ? (step / (count - 1)) * 100 : 100
  return (
    <div className="player" role="group" aria-label="Animation player">
      <span className="player-count">Step <b>{step + 1}</b> of {count}</span>
      <div className="player-track" role="group" aria-label="Steps">
        <span className="player-line" aria-hidden><span style={{ width: `${pct}%` }} /></span>
        {Array.from({ length: count }, (_, k) => (
          <button key={k} className={`player-dot ${k < step ? 'past' : ''} ${k === step ? 'cur' : ''}`} style={{ left: `${count > 1 ? (k / (count - 1)) * 100 : 0}%` }}
            onClick={() => onSeek(k)} aria-label={`Frame ${k + 1}: ${titles[k] ?? ''}`} aria-current={k === step ? 'step' : undefined} title={titles[k]} />
        ))}
      </div>
      <div className="player-btns">
        <button onClick={onReset} aria-label="Rewind to the first frame" title="Rewind to the start"><Glyph d="reset" /></button>
        <button onClick={() => onSeek(step - 1)} disabled={step === 0} aria-label="Back one frame" title="Back one frame"><Glyph d="back" /></button>
        <button className="player-main" onClick={onToggle} aria-label={playing ? 'Pause the walkthrough' : step >= count - 1 ? 'Run the walkthrough again' : 'Run the walkthrough'} aria-pressed={playing} title={playing ? 'Pause (Space)' : 'Play (Space)'}><Glyph d={playing ? 'pause' : 'play'} /></button>
        <button onClick={() => onSeek(step + 1)} disabled={step >= count - 1} aria-label="Forward one frame" title="Forward one frame"><Glyph d="next" /></button>
      </div>
      <label className="player-speed">
        <span className="sr-only">Speed</span>
        <select value={speed} onChange={(e) => onSpeed(Number(e.target.value) as Speed)} aria-label="Animation speed">
          {SPEEDS.map((s) => <option key={s} value={s}>{s}x</option>)}
        </select>
      </label>
      <button className="player-full" onClick={toggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'} title="Full screen"><Glyph d="full" /></button>
    </div>
  )
}

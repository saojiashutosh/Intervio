import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, m } from 'framer-motion'
import { api } from '../api'
import { useAuth } from '../context'
import { PRESENCE, T, fade, shake } from '../motion'

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)           // a repeated failure shakes again, even with the same message
  const [busy, setBusy] = useState(false)
  const { signIn } = useAuth()
  const nav = useNavigate()

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const r = await (mode === 'login' ? api.login : api.register)(username.trim(), password)
      signIn(r.token, r.username)
      nav('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setAttempt((n) => n + 1)
    } finally { setBusy(false) }
  }

  return (
    <form className="card auth" onSubmit={submit}>
      <m.h1 key={mode} variants={fade} initial="hidden" animate="show">{mode === 'login' ? 'Sign in' : 'Create account'}</m.h1>
      <p className="muted small">An account syncs your progress across devices and enables spaced-repetition review.</p>
      <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required minLength={3} maxLength={30} /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : 1} /></label>
      <AnimatePresence initial={false}>
        {error && (
          <m.p key={attempt} className="note bad" role="alert" {...PRESENCE}
            variants={{ hidden: { opacity: 0, y: -4 }, show: { opacity: 1, y: 0, x: shake.x }, exit: fade.exit }}
            transition={{ opacity: T.enter, y: T.enter, x: shake.transition }}>
            {error}
          </m.p>
        )}
      </AnimatePresence>
      <button className="btn primary" disabled={busy} aria-busy={busy}>{busy ? <><span className="spinner" aria-hidden="true" />Please wait…</> : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      <button type="button" className="linklike" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null) }}>
        {mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}
      </button>
    </form>
  )
}

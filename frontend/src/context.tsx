import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, store } from './api'
import type { Content } from './types'

/* ---------- Content ---------- */
interface ContentState { content: Content | null; error: string | null }
const ContentCtx = createContext<ContentState>({ content: null, error: null })
export const useContent = () => useContext(ContentCtx)

/* ---------- Auth ---------- */
interface AuthState {
  user: string | null
  signIn: (token: string, user: string) => void
  signOut: () => void
}
const AuthCtx = createContext<AuthState>({ user: null, signIn: () => {}, signOut: () => {} })
export const useAuth = () => useContext(AuthCtx)

/* ---------- Progress: server when signed in, localStorage otherwise ---------- */
interface ProgressState { done: Set<string>; toggle: (key: string) => void; isDone: (key: string) => boolean; notice: string | null; dismissNotice: () => void }
const ProgressCtx = createContext<ProgressState>({ done: new Set(), toggle: () => {}, isDone: () => false, notice: null, dismissNotice: () => {} })
export const useProgress = () => useContext(ProgressCtx)

const LOCAL_KEY ='intervio.progress'
const readLocal = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]')
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : []   // new Set(non-array) would throw before the first paint
  } catch { return [] }
}
const writeLocal = (keys: string[]) => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(keys)) } catch { /* private mode */ } }

export function Providers({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<Content | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [user, setUser] = useState<string | null>(store.token ? store.user : null)
  const [done, setDone] = useState<Set<string>>(() => new Set(store.token ? [] : readLocal()))
  const [notice, setNotice] = useState<string | null>(null)
  const dismissNotice = useCallback(() => setNotice(null), [])

  useEffect(() => {
    api.content().then(setContent).catch((e) => { console.error('Content load failed:', e); setError('unavailable') })
  }, [])

  useEffect(() => {
    if (!user) { setDone(new Set(readLocal())); return }
    let cancelled = false
    ;(async () => {
      try {
        const { keys } = await api.progress()
        if (cancelled) return
        setDone(new Set(keys))
        // Progress made while signed out lives only in this browser. Move it into the account (the server toggles, so send only
        // what it does not have yet), then drop the browser copy. If anything fails, the copy stays and the next sign-in retries.
        const have = new Set(keys)
        for (const k of readLocal().filter((x) => !have.has(x))) {
          try { await api.toggle(k) } catch (e) { if (e instanceof ApiError && e.status === 400) continue; throw e }   // 400: not a valid key, skip it
          if (cancelled) return
          setDone((prev) => new Set(prev).add(k))
        }
        writeLocal([])
      } catch (e) {
        // Sign out only when the token is rejected (401). An outage must not log everyone out.
        if (!cancelled && e instanceof ApiError && e.status === 401) setUser(null)
      }
    })()
    return () => { cancelled = true }
  }, [user])

  const signIn = useCallback((token: string, name: string) => { store.set(token, name); setUser(name) }, [])
  const signOut = useCallback(() => { store.clear(); setUser(null) }, [])

  const toggle = useCallback((key: string) => {
    // optimistic update, then reconcile with the server
    setDone((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key); else next.add(key)
      if (!user) writeLocal([...next])
      return next
    })
    if (user) {
      api.toggle(key).then((r) => setDone((prev) => {
        const next = new Set(prev)
        if (r.done) next.add(key); else next.delete(key)
        return next
      })).catch((e) => {
        // Not saved: undo the optimistic change so the screen never shows progress the server does not have.
        setDone((prev) => {
          const next = new Set(prev)
          if (next.has(key)) next.delete(key); else next.add(key)
          return next
        })
        if (e instanceof ApiError && e.status === 401) { setUser(null); setNotice('You were signed out. Please sign in again.'); return }
        setNotice('Could not save your progress. Please check your connection and try again.')
      })
    }
  }, [user])

  const progress = useMemo<ProgressState>(() => ({ done, toggle, isDone: (k) => done.has(k), notice, dismissNotice }), [done, toggle, notice, dismissNotice])
  const auth = useMemo<AuthState>(() => ({ user, signIn, signOut }), [user, signIn, signOut])

  return (
    <ContentCtx.Provider value={{ content, error }}>
      <AuthCtx.Provider value={auth}>
        <ProgressCtx.Provider value={progress}>{children}</ProgressCtx.Provider>
      </AuthCtx.Provider>
    </ContentCtx.Provider>
  )
}

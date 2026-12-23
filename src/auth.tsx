import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createClient, type Session } from '@supabase/supabase-js'
import { Eye, EyeOff } from 'lucide-react'
import { Navigate } from 'react-router-dom'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = url && key ? createClient(url, key) : null

export type Profile = {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  role: 'admin' | 'student'
  is_active: boolean
  chat_enabled: boolean
}
const Ctx = createContext<{ profile: Profile | null; refresh: () => void }>({ profile: null, refresh: () => {} })
export const useProfile = () => useContext(Ctx).profile
export const useRefreshProfile = () => useContext(Ctx).refresh
export const home = (p: Profile) => (p.role === 'admin' ? '/admin' : '/student')
export const signOut = () => supabase?.auth.signOut()

const Note = ({ children }: { children: ReactNode }) => <div role="status" className="grid min-h-dvh place-content-center gap-3 p-6 text-center">{children}</div>

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [loaded, setLoaded] = useState<{ id: string; profile: Profile | null } | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const id = session?.user.id

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    setLoaded(null)
    setError('')
    if (!supabase || !id) return
    let live = true
    supabase.from('profiles').select('id, username, display_name, avatar_url, role, is_active, chat_enabled').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (!live) return
      if (error) setError('Profil yuklanmadi. Internetni tekshirib, qayta urinib koʻring.')
      else setLoaded({ id, profile: data as Profile | null })
    })
    return () => { live = false }
  }, [id, tick])

  if (!supabase) return <Note>.env.local faylida Supabase URL va kalit yoʻq. Faylni toʻldirib, serverni qayta ishga tushiring.</Note>
  if (error) return <Note><p>{error}</p><button className="font-bold underline" onClick={() => location.reload()}>Qayta urinish</button></Note>
  if (session === undefined || (id && loaded?.id !== id)) return <Note>Yuklanmoqda…</Note>
  if (id && !loaded?.profile?.is_active) return <Note><p>Bu hisob faol emas. Oʻqituvchiga murojaat qiling.</p><button className="font-bold underline" onClick={signOut}>Chiqish</button></Note>
  return <Ctx.Provider value={{ profile: id ? loaded!.profile : null, refresh: () => setTick((t) => t + 1) }}>{children}</Ctx.Provider>
}

export function Guard({ role, children }: { role: Profile['role']; children: ReactNode }) {
  const { profile: p } = useContext(Ctx)
  if (!p) return <Navigate to="/login" replace />
  return p.role === role ? children : <Navigate to={home(p)} replace />
}

export function Login() {
  const { profile } = useContext(Ctx)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (profile) return <Navigate to={home(profile)} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase!.auth.signInWithPassword({ email: `${name.trim().toLowerCase()}@students.invalid`, password })
    if (error) {
      setError(error.code === 'invalid_credentials' ? 'Login yoki parol notoʻgʻri.' : 'Kirib boʻlmadi. Birozdan keyin qayta urinib koʻring.')
      setBusy(false)
    }
  }
  const input = 'mt-1 min-h-14 w-full rounded-2xl border-2 border-line bg-bg px-4'
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-5 p-5">
      <div className="rounded-3xl bg-[#2563eb] p-6 text-center text-white">
        <p aria-hidden className="text-7xl">🏎️</p>
        <h1 className="text-3xl font-extrabold">Bilim poygasi</h1>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <label className="block font-bold">Login<input className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoCapitalize="none" required /></label>
        <label className="block font-bold">
          Parol
          <div className="relative mt-1">
            <input className={`${input} mt-0 pr-14`} type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            <button
              type="button"
              aria-label={show ? 'Parolni yashirish' : 'Parolni koʻrsatish'}
              onClick={() => setShow(!show)}
              className="absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-content-center rounded-xl opacity-75 hover:opacity-100"
            >
              {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </button>
          </div>
        </label>
        {error && <p role="alert" className="font-bold text-red-700 dark:text-red-300">{error}</p>}
        <button disabled={busy} className="min-h-16 w-full rounded-3xl bg-[#c2500a] text-2xl font-extrabold text-white shadow-[0_6px_0_#833504] active:translate-y-1 active:shadow-none disabled:opacity-60">{busy ? 'Kirilmoqda…' : 'Kirish'}</button>
      </form>
    </main>
  )
}

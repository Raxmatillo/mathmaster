import { useEffect, useState, type FormEvent } from 'react'
import { supabase, useProfile, useRefreshProfile } from '@/auth'
import { Button } from '@/components/ui/button'
import { cn } from '@/utils/cn'

type Summary = {
  all_points: number
  quiz_points: number
  trainer_points: number
  race_points: number
  trainer_sessions: number
  trainer_correct: number
  trainer_total: number
  best_streak: number
  races_played: number
  races_won: number
  quizzes_done: number
}

const avatars = ['🦁', '🐯', '🐼', '🦊', '🐨', '🐸', '🦉', '🚀', '🌟', '🏆']
const input = 'mt-1 min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4 text-base'
const opLabel = { add: 'Qoʻshish', sub: 'Ayirish', mul: 'Koʻpaytirish', div: 'Boʻlish' }
type RecentTrainer = { id: string; operation: keyof typeof opLabel; correct: number; total: number; points: number }
type RecentQuiz = { id: string; score: number | null; max_score: number | null; assignments: { title: string } | null }

export default function Profile() {
  const profile = useProfile()
  const refresh = useRefreshProfile()
  const [name, setName] = useState(profile?.display_name ?? '')
  const [avatar, setAvatar] = useState(profile?.avatar_url || '🦁')
  const [summary, setSummary] = useState<Summary | null>(null)
  const [recentTrainer, setRecentTrainer] = useState<RecentTrainer[]>([])
  const [recentQuizzes, setRecentQuizzes] = useState<RecentQuiz[]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile) {
      setName(profile.display_name)
      setAvatar(profile.avatar_url || '🦁')
    }
  }, [profile])

  useEffect(() => {
    supabase!.rpc('student_summary').then(({ data }) => {
      if (data) setSummary(data as Summary)
    })
    supabase!.from('trainer_sessions').select('id, operation, correct, total, points').order('created_at', { ascending: false }).limit(5).then(({ data }) => {
      if (data) setRecentTrainer(data as RecentTrainer[])
    })
    supabase!.from('test_attempts').select('id, score, max_score, assignments(title)').not('submitted_at', 'is', null).order('submitted_at', { ascending: false }).limit(5).then(({ data }) => {
      if (data) setRecentQuizzes(data as unknown as RecentQuiz[])
    })
  }, [])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    const { error } = await supabase!.rpc('update_my_profile', { p_display_name: name, p_avatar_url: avatar })
    setBusy(false)
    if (error) return setMsg('Saqlanmadi. Ism 1–60 belgi boʻlsin.')
    setMsg('Profil yangilandi!')
    refresh()
  }

  const badges = summary ? [
    { label: 'Birinchi qadam', desc: '100+ ball toʻplash', ok: summary.all_points >= 100, icon: '🌱' },
    { label: 'Tezkor hisobchi', desc: 'Trenajorda 10 seriya', ok: summary.best_streak >= 10, icon: '⚡' },
    { label: 'Poyga chempioni', desc: 'Poygada gʻalaba qozonish', ok: summary.races_won >= 1, icon: '🏎️' },
    { label: 'Bilimdon', desc: '3 ta topshiriqni bajarish', ok: summary.quizzes_done >= 3, icon: '🎓' },
  ] : []

  return (
    <section className="mx-auto max-w-xl space-y-6">
      <h1 className="text-3xl font-extrabold">Profil</h1>

      <form onSubmit={save} className="space-y-4 rounded-3xl border-2 border-line bg-card p-5">
        <div className="flex items-center gap-4">
          <span aria-hidden className="grid size-16 place-content-center rounded-2xl bg-primary/15 text-4xl">{avatar}</span>
          <div>
            <p className="text-xl font-extrabold">{profile?.display_name}</p>
            <p className="text-sm opacity-75">Login: {profile?.username}</p>
          </div>
        </div>

        <div>
          <p className="mb-2 font-bold">Avatar tanlang</p>
          <div className="flex flex-wrap gap-2">
            {avatars.map((a) => (
              <button
                type="button"
                key={a}
                aria-label={`Avatar ${a}`}
                aria-pressed={avatar === a}
                onClick={() => setAvatar(a)}
                className={cn('grid size-12 place-content-center rounded-2xl border-2 border-line text-2xl', avatar === a && 'border-primary bg-primary/15 ring-2 ring-primary')}
              >
                {a}
              </button>
            ))}
          </div>
        </div>

        <label className="block font-bold">
          Ism
          <input className={input} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        {msg && <p role="status" className="font-bold">{msg}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Saqlanmoqda…' : 'Saqlash'}</Button>
      </form>

      {summary && (
        <div className="space-y-4">
          <h2 className="text-2xl font-extrabold">Yutuqlar</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {badges.map((b) => (
              <div key={b.label} className={cn('flex items-center gap-3 rounded-3xl border-2 border-line p-4', b.ok ? 'border-sun bg-sun/20' : 'opacity-50')}>
                <span aria-hidden className="text-3xl">{b.icon}</span>
                <div>
                  <p className="font-extrabold">{b.label}</p>
                  <p className="text-sm">{b.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <h2 className="text-2xl font-extrabold">Ballar tafsiloti</h2>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl border-2 border-line p-3"><p className="text-sm font-bold opacity-75">Topshiriq</p><p className="text-2xl font-extrabold">{summary.quiz_points}</p></div>
            <div className="rounded-2xl border-2 border-line p-3"><p className="text-sm font-bold opacity-75">Trenajor</p><p className="text-2xl font-extrabold">{summary.trainer_points}</p></div>
            <div className="rounded-2xl border-2 border-line p-3"><p className="text-sm font-bold opacity-75">Poyga</p><p className="text-2xl font-extrabold">{summary.race_points}</p></div>
          </div>

          {recentQuizzes.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xl font-extrabold">Oxirgi topshiriqlar</h2>
              <ul className="space-y-2">
                {recentQuizzes.map((q) => (
                  <li key={q.id} className="flex justify-between rounded-2xl border-2 border-line bg-card px-4 py-3 font-bold">
                    <span className="truncate">{q.assignments?.title ?? 'Topshiriq'}</span>
                    <span>{q.score ?? 0} / {q.max_score ?? 0}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {recentTrainer.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xl font-extrabold">Oxirgi trenajor mashqlari</h2>
              <ul className="space-y-2">
                {recentTrainer.map((t) => (
                  <li key={t.id} className="flex justify-between rounded-2xl border-2 border-line bg-card px-4 py-3 font-bold">
                    <span>{opLabel[t.operation]} ({t.correct}/{t.total})</span>
                    <span>+{t.points} ⭐</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

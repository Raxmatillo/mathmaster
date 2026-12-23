import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Calculator, Car, Trophy } from 'lucide-react'
import { supabase, useProfile } from '@/auth'

type Summary = {
  today_points: number
  week_points: number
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
  active_tasks: number
}

const links = [
  { to: '/student/tasks', label: 'Topshiriqlar', icon: BookOpen, color: 'bg-primary text-on' },
  { to: '/student/trainer', label: 'Trenajor', icon: Calculator, color: 'bg-sun text-[#3b2a00]' },
  { to: '/student/race', label: 'Poyga', icon: Car, color: 'border-2 border-line bg-card' },
  { to: '/student/leaders', label: 'Liderlar', icon: Trophy, color: 'border-2 border-line bg-card' },
]

export default function StudentHome() {
  const profile = useProfile()
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let live = true
    supabase!.rpc('student_summary').then(({ data, error }) => {
      if (!live) return
      if (error) setError(true)
      else setSummary(data as Summary)
    })
    return () => { live = false }
  }, [])

  const accuracy = summary && summary.trainer_total > 0
    ? Math.round((summary.trainer_correct / summary.trainer_total) * 100)
    : 0

  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-4 rounded-3xl border-2 border-line bg-card p-5">
        <span aria-hidden className="grid size-16 place-content-center rounded-2xl bg-primary/15 text-4xl">
          {profile?.avatar_url || '🦁'}
        </span>
        <div>
          <h1 className="text-3xl font-extrabold">Salom, {profile?.display_name}!</h1>
          <p className="opacity-80">Bugun yangi marralarni zabt etamiz!</p>
        </div>
      </div>

      {error && <p role="alert" className="font-bold">Maʼlumot yuklanmadi. Sahifani yangilang.</p>}

      {summary ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-3xl border-2 border-sun bg-sun p-4 text-[#3b2a00]">
              <p className="text-sm font-bold">Bugungi ball</p>
              <p className="text-3xl font-extrabold">{summary.today_points} ⭐</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <p className="text-sm font-bold opacity-75">Haftalik ball</p>
              <p className="text-3xl font-extrabold">{summary.week_points}</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <p className="text-sm font-bold opacity-75">Jami ball</p>
              <p className="text-3xl font-extrabold">{summary.all_points}</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <p className="text-sm font-bold opacity-75">Yangi topshiriq</p>
              <p className="text-3xl font-extrabold">{summary.active_tasks}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {links.map(({ to, label, icon: Icon, color }) => (
              <Link key={to} to={to} className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-3xl p-4 text-center font-extrabold ${color}`}>
                <Icon aria-hidden className="size-7" />
                <span>{label}</span>
              </Link>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <h2 className="font-extrabold">📚 Topshiriqlar</h2>
              <p className="mt-1 text-2xl font-extrabold">{summary.quizzes_done} ta bajarilgan</p>
              <p className="text-sm opacity-75">Ball: {summary.quiz_points}</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <h2 className="font-extrabold">🧮 Trenajor</h2>
              <p className="mt-1 text-2xl font-extrabold">{accuracy}% aniqlik</p>
              <p className="text-sm opacity-75">{summary.trainer_sessions} mashq · Seriya: {summary.best_streak}</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <h2 className="font-extrabold">🏎️ Poyga</h2>
              <p className="mt-1 text-2xl font-extrabold">{summary.races_won} / {summary.races_played} gʻalaba</p>
              <p className="text-sm opacity-75">Ball: {summary.race_points}</p>
            </div>
          </div>
        </>
      ) : !error && <p role="status">Yuklanmoqda…</p>}
    </section>
  )
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Car, ListChecks, Users } from 'lucide-react'
import { supabase } from '@/auth'

type Stats = {
  students: number
  activeStudents: number
  assignments: number
  published: number
  attempts: number
  trainerSessions: number
  races: number
  top: { name: string; points: number }[]
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let live = true
    Promise.all([
      supabase!.from('profiles').select('is_active').eq('role', 'student'),
      supabase!.from('assignments').select('published'),
      supabase!.from('test_attempts').select('id', { count: 'exact', head: true }).not('submitted_at', 'is', null),
      supabase!.from('trainer_sessions').select('id', { count: 'exact', head: true }),
      supabase!.from('race_rooms').select('id', { count: 'exact', head: true }).eq('status', 'finished'),
      supabase!.rpc('leaderboard', { p_period: 'week' }),
    ]).then(([s, a, att, tr, rc, lb]) => {
      if (!live) return
      if (s.error || a.error || att.error || tr.error || rc.error) return setError(true)
      const studs = s.data ?? []
      const tasks = a.data ?? []
      setStats({
        students: studs.length,
        activeStudents: studs.filter((x) => x.is_active).length,
        assignments: tasks.length,
        published: tasks.filter((x) => x.published).length,
        attempts: att.count ?? 0,
        trainerSessions: tr.count ?? 0,
        races: rc.count ?? 0,
        top: ((lb.data ?? []) as { name: string; points: number }[]).slice(0, 5),
      })
    })
    return () => { live = false }
  }, [])

  const quick = [
    { to: '/admin/students', label: 'Oʻquvchilar', icon: Users },
    { to: '/admin/tasks', label: 'Topshiriqlar', icon: BookOpen },
    { to: '/admin/results', label: 'Natijalar', icon: ListChecks },
    { to: '/admin/race', label: 'Poyga statistikasi', icon: Car },
  ]

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-extrabold">Dashboard</h1>
      {error && <p role="alert" className="font-bold">Statistika yuklanmadi.</p>}
      {!stats ? !error && <p role="status">Yuklanmoqda…</p> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <p className="text-sm font-bold opacity-75">Oʻquvchilar</p>
              <p className="text-3xl font-extrabold">{stats.activeStudents} / {stats.students}</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <p className="text-sm font-bold opacity-75">Topshiriqlar (eʼlon)</p>
              <p className="text-3xl font-extrabold">{stats.published} / {stats.assignments}</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <p className="text-sm font-bold opacity-75">Topshirilgan testlar</p>
              <p className="text-3xl font-extrabold">{stats.attempts}</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <p className="text-sm font-bold opacity-75">Trenajor mashqlari</p>
              <p className="text-3xl font-extrabold">{stats.trainerSessions}</p>
            </div>
            <div className="rounded-3xl border-2 border-line bg-card p-4">
              <p className="text-sm font-bold opacity-75">Tugagan poygalar</p>
              <p className="text-3xl font-extrabold">{stats.races}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {quick.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-line bg-card p-3 text-center font-bold hover:border-primary">
                <Icon aria-hidden />
                <span className="text-sm">{label}</span>
              </Link>
            ))}
          </div>

          <div className="rounded-3xl border-2 border-line bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">🏆 Haftalik Top 5</h2>
              <Link to="/admin/leaders" className="font-bold underline">Barchasi</Link>
            </div>
            {!stats.top.length ? <p className="opacity-75">Hali ball toʻplagan oʻquvchilar yoʻq.</p> : (
              <ol className="space-y-2">
                {stats.top.map((t, i) => (
                  <li key={i} className="flex justify-between rounded-2xl border border-line px-4 py-2 font-bold">
                    <span>{i + 1}. {t.name}</span>
                    <span>{t.points} ⭐</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </>
      )}
    </section>
  )
}

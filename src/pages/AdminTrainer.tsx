import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { supabase } from '@/auth'
import { Button } from '@/components/ui/button'

type SessionRow = {
  id: string
  operation: 'add' | 'sub' | 'mul' | 'div'
  digits: number
  difficulty: 'easy' | 'medium' | 'hard'
  total: number
  correct: number
  best_streak: number
  points: number
  created_at: string
  profiles: { display_name: string; username: string } | null
}

const opLabel = { add: 'Qoʻshish', sub: 'Ayirish', mul: 'Koʻpaytirish', div: 'Boʻlish' }
const diffLabel = { easy: 'Oson', medium: 'Oʻrta', hard: 'Qiyin' }
const input = 'min-h-12 w-full rounded-2xl border-2 border-line bg-bg px-4'

export default function AdminTrainer() {
  const [rows, setRows] = useState<SessionRow[] | null>(null)
  const [search, setSearch] = useState('')
  const [op, setOp] = useState('')
  const [error, setError] = useState(false)

  useEffect(() => {
    supabase!
      .from('trainer_sessions')
      .select('id, operation, digits, difficulty, total, correct, best_streak, points, created_at, profiles(display_name, username)')
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        if (error) setError(true)
        else setRows(data as unknown as SessionRow[])
      })
  }, [])

  const filtered = rows?.filter((r) => {
    const matchText = `${r.profiles?.display_name ?? ''} ${r.profiles?.username ?? ''}`.toLowerCase().includes(search.toLowerCase())
    const matchOp = !op || r.operation === op
    return matchText && matchOp
  })

  const totals = filtered?.reduce(
    (acc, r) => ({
      sessions: acc.sessions + 1,
      total: acc.total + r.total,
      correct: acc.correct + r.correct,
      points: acc.points + r.points,
    }),
    { sessions: 0, total: 0, correct: 0, points: 0 },
  )

  const downloadExcel = async () => {
    if (!filtered) return
    const { exportToExcel } = await import('@/utils/excel')
    exportToExcel(
      'trenajor-statistikasi.xlsx',
      'Trenajor',
      ['Oʻquvchi', 'Amal', 'Xona', 'Qiyinlik', 'Toʻgʻri', 'Jami', 'Seriya', 'Ball', 'Sana'],
      filtered.map((r) => [
        r.profiles?.display_name,
        opLabel[r.operation],
        r.digits,
        diffLabel[r.difficulty],
        r.correct,
        r.total,
        r.best_streak,
        r.points,
        new Date(r.created_at).toLocaleString('uz-UZ'),
      ]),
    )
  }

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">Trenajor statistikasi</h1>
        <Button variant="outline" onClick={downloadExcel} disabled={!filtered?.length}>
          <Download className="size-5" /> Excel yuklab olish
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <input className={input} placeholder="Oʻquvchi boʻyicha qidirish…" aria-label="Qidirish" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={input} aria-label="Amal" value={op} onChange={(e) => setOp(e.target.value)}>
          <option value="">Barcha amallar</option>
          {Object.entries(opLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {totals && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border-2 border-line bg-card p-3"><p className="text-sm font-bold opacity-75">Mashqlar</p><p className="text-2xl font-extrabold">{totals.sessions}</p></div>
          <div className="rounded-2xl border-2 border-line bg-card p-3"><p className="text-sm font-bold opacity-75">Aniqlik</p><p className="text-2xl font-extrabold">{totals.total ? Math.round((totals.correct / totals.total) * 100) : 0}%</p></div>
          <div className="rounded-2xl border-2 border-line bg-card p-3"><p className="text-sm font-bold opacity-75">Jami ball</p><p className="text-2xl font-extrabold">{totals.points}</p></div>
        </div>
      )}

      {error && <p role="alert" className="font-bold">Maʼlumot yuklanmadi.</p>}
      {!filtered ? !error && <p role="status">Yuklanmoqda…</p> : !filtered.length ? <p>Mashqlar topilmadi.</p> : (
        <ul className="space-y-2">
          {filtered.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border-2 border-line bg-card p-4">
              <div>
                <p className="font-extrabold">{r.profiles?.display_name ?? 'Nomaʼlum'} — {opLabel[r.operation]} ({r.digits} xonali, {diffLabel[r.difficulty]})</p>
                <p className="text-sm opacity-75">Toʻgʻri: {r.correct} / {r.total} · Eng yaxshi seriya: {r.best_streak}</p>
              </div>
              <span className="text-lg font-extrabold">{r.points} ⭐</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
